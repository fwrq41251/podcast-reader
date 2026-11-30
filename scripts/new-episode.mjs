import { execFile } from 'node:child_process';
import { mkdir, mkdtemp, readdir, readFile, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { createInterface } from 'node:readline/promises';
import { promisify } from 'node:util';

const execute = promisify(execFile);
const root = process.cwd();
const args = process.argv.slice(2);

function usage() {
  console.error("用法：npm run episode:new -- 'YOUTUBE_URL' [--slug episode-name]");
}

function youtubeId(value) {
  try {
    const url = new URL(value);
    const host = url.hostname.toLowerCase();
    if (url.protocol !== 'https:') return null;
    let id;
    if (host === 'youtu.be') id = url.pathname.match(/^\/([^/]+)\/?$/)?.[1];
    else if (['youtube.com', 'www.youtube.com', 'm.youtube.com', 'music.youtube.com'].includes(host)) {
      id = url.pathname === '/watch' ? url.searchParams.get('v') : url.pathname.match(/^\/(?:shorts|live|embed)\/([^/]+)\/?$/)?.[1];
    }
    return /^[A-Za-z0-9_-]{11}$/.test(id ?? '') ? id : null;
  } catch {
    return null;
  }
}

function subtitleTrack(info) {
  const find = (tracks, codes) => codes.find((code) =>
    Array.isArray(tracks?.[code]) && tracks[code].length > 0);
  const manual = find(info.subtitles, ['en-orig', 'en', 'en-US', 'en-GB']);
  if (manual) return { code: manual, kind: '上传字幕（需核对语言和质量）', flag: '--write-subs' };
  const original = find(info.automatic_captions, ['en-orig']);
  if (original) return { code: original, kind: '英文自动字幕', flag: '--write-auto-subs' };
  if (/^en(?:-|$)/i.test(info.language ?? '')) {
    const english = find(info.automatic_captions, ['en', 'en-US', 'en-GB']);
    if (english) return { code: english, kind: '英文自动字幕', flag: '--write-auto-subs' };
  }
  return null;
}

function isoDate(value) {
  return /^\d{8}$/.test(value ?? '') ? `${value.slice(0, 4)}-${value.slice(4, 6)}-${value.slice(6)}` : '';
}

async function main() {
  const url = args[0];
  const id = youtubeId(url);
  if (!id || (args.length !== 1 && !(args.length === 3 && args[1] === '--slug'))) {
    usage();
    process.exitCode = 1;
    return;
  }
  const requestedSlug = args[2];
  if (requestedSlug && !/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(requestedSlug)) {
    throw new Error('slug 只能包含小写字母、数字和连接符，且不能以连接符开头或结尾。');
  }

  const canonicalUrl = `https://www.youtube.com/watch?v=${id}`;
  const existingFiles = await readdir(path.join(root, 'src/content'));
  const existing = await Promise.all(existingFiles.filter((file) => file.endsWith('.md')).map(async (file) => ({
    file,
    content: await readFile(path.join(root, 'src/content', file), 'utf8'),
  })));
  const matching = existing.find(({ content }) => content.includes(id));
  if (matching) console.log(`提示：现有单集 ${matching.file} 包含此视频 ID，请确认是否重复。`);

  let info = {};
  try {
    const result = await execute('yt-dlp', ['--dump-single-json', '--skip-download', '--no-playlist', canonicalUrl], {
      maxBuffer: 32 * 1024 * 1024,
      timeout: 60000,
    });
    info = JSON.parse(result.stdout);
  } catch (error) {
    console.error(`无法获取视频资料：${error.code === 'ENOENT' ? '未安装 yt-dlp，或不在 PATH 中' : error.message}`);
    console.error('将继续创建空白草稿，请手动核对并补全资料。');
  }

  const defaults = {
    title: typeof info.title === 'string' ? info.title : '',
    show: '',
    guest: '',
    date: isoDate(info.upload_date),
    slug: requestedSlug ?? `youtube-${id.toLowerCase()}`,
  };
  console.log(`视频标题：${defaults.title || '未取得'}`);
  console.log(`频道：${info.channel || info.uploader || '未取得'}（不自动作为节目名称）`);
  console.log(`视频上传日期：${defaults.date || '未取得'}（需核对节目发布日期）`);
  console.log(`时长：${info.duration_string || '未取得'}`);

  const track = subtitleTrack(info);
  console.log(`字幕：${track ? `${track.kind}（${track.code}）` : '未找到可确认的英文原文字幕'}`);
  const reader = process.stdin.isTTY ? createInterface({ input: process.stdin, output: process.stdout }) : null;
  async function ask(label, fallback = '') {
    if (!reader) return fallback;
    const value = (await reader.question(`${label}${fallback ? ` [${fallback}]` : ''}：`)).trim();
    return value || fallback;
  }

  let title;
  let show;
  let guest;
  let date;
  let slug;
  try {
    title = await ask('英文节目标题（请核对）', defaults.title);
    show = await ask('节目名称（未知可留空）');
    guest = await ask('嘉宾（未知可留空）');
    date = await ask('节目发布日期 YYYY-MM-DD（请核对）', defaults.date);
    slug = await ask('草稿文件名 slug', defaults.slug);
  } finally {
    reader?.close();
  }
  if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug)) {
    throw new Error('slug 只能包含小写字母、数字和连接符，且不能以连接符开头或结尾。');
  }
  if (existingFiles.includes(`${slug}.md`)) {
    throw new Error(`src/content/${slug}.md 已存在，请选择其他 slug。`);
  }
  if (date && (!/^\d{4}-\d{2}-\d{2}$/.test(date) || Number.isNaN(Date.parse(date)) ||
    new Date(date).toISOString().slice(0, 10) !== date)) {
    throw new Error('日期应为有效的 YYYY-MM-DD，或留空待确认。');
  }

  const draftDirectory = path.join(root, 'drafts');
  const draftPath = path.join(draftDirectory, `${slug}.md`);
  await mkdir(draftDirectory, { recursive: true });
  const yaml = (value) => JSON.stringify(value);
  const content = `---
originalTitle: ${yaml(title)}
show: ${yaml(show)}
guest: ${yaml(guest)}
date: ${yaml(date)}
video: ${yaml(canonicalUrl)}
topics: []
description: ""
---

待核对节目资料、阅读全文并撰写中文导读。完成前请勿移入 src/content/。
`;
  try {
    await writeFile(draftPath, content, { flag: 'wx' });
  } catch (error) {
    if (error.code === 'EEXIST') throw new Error(`草稿 drafts/${slug}.md 已存在，不会覆盖。`);
    throw error;
  }
  console.log(`草稿：drafts/${slug}.md`);

  if (track) {
    const subtitleDirectory = await mkdtemp(path.join(tmpdir(), 'podcast-subtitles-'));
    try {
      await execute('yt-dlp', [
        '--skip-download', '--no-playlist', track.flag, '--sub-langs', track.code,
        '--sub-format', 'vtt', '-o', path.join(subtitleDirectory, 'episode'), canonicalUrl,
      ], { maxBuffer: 8 * 1024 * 1024, timeout: 60000 });
      const files = await readdir(subtitleDirectory);
      const subtitle = files.find((file) => file.endsWith('.vtt'));
      console.log(subtitle ? `本地字幕：${path.join(subtitleDirectory, subtitle)}` : '未能下载字幕，请手动查找原文。');
    } catch (error) {
      console.error(`字幕下载失败，请手动查找原文：${error.message}`);
    }
  }
  if (!reader) console.log('非交互模式：节目名称和嘉宾需手动填写，所有资料均需核对。');
  console.log('请按 docs/episode-guide.md 核对资料并撰写导读，完成后再移入 src/content/。');
}

main().catch((error) => {
  console.error(error.message);
  process.exitCode = 1;
});
