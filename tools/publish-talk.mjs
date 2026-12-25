#!/usr/bin/env node
/**
 * 发布一篇 BrownieSlide 讲稿到博客的 Talk 页。
 *
 * 用法：
 *   node tools/publish-talk.mjs <slug> [--project <BrownieSlide 目录>]
 *       [--title <标题>] [--date <YYYY-MM-DD>] [--html <文件名>]
 *   node tools/publish-talk.mjs --slug <slug> [选项]
 *
 * 默认从博客同级的 ../BrownieSlide 读取 BrownieSlide.html 和 assets/，
 * 标题取自讲稿封面的第一个一级标题，日期默认为当天。
 */
import { cp, mkdir, readFile, rm, stat, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const SLUG_RE = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

function usage() {
  console.log(`用法：
  node tools/publish-talk.mjs <slug> [选项]
  node tools/publish-talk.mjs --slug <slug> [选项]

选项：
  --slug <slug>        URL 片段，例如 essential-computer-knowledge
  --project <目录>     BrownieSlide 项目目录，默认 ../BrownieSlide
  --title <标题>       覆盖讲稿封面的标题
  --date <YYYY-MM-DD>  列表显示的日期，默认当天
  --html <文件名>      要发布的 HTML，默认 BrownieSlide.html

发布结果：
  source/talks/<slug>/index.html   幻灯片
  source/talks/<slug>/assets/      幻灯片引用的 assets 目录
  source/_data/talks.json           Talk 列表数据`);
}

function fail(message) {
  console.error(`错误：${message}`);
  process.exit(1);
}

function parseArgs(argv) {
  const args = {};
  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (arg === '--') {
      // 有些 npm 配置会把 `--slug` 之类的前导短横线吞掉，位置参数是更稳妥的写法。
      continue;
    }
    if (arg === '--help' || arg === '-h') {
      args.help = true;
    } else if (arg.startsWith('--')) {
      const equals = arg.indexOf('=');
      let key;
      let value;
      if (equals > 2) {
        key = arg.slice(2, equals);
        value = arg.slice(equals + 1);
      } else {
        key = arg.slice(2);
        value = argv[i + 1];
        if (value === undefined || value.startsWith('--')) fail(`参数 --${key} 缺少值`);
        i += 1;
      }
      args[key] = value;
    } else if (!args.slug) {
      // 支持 `npm run talk -- essential-computer-knowledge`。
      args.slug = arg;
    } else {
      fail(`无法识别的参数：${arg}`);
    }
  }
  return args;
}

function today() {
  const now = new Date();
  const pad = (value) => String(value).padStart(2, '0');
  return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
}

function escapeHtml(value) {
  return String(value)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

function extractTitle(markdown) {
  const cover = markdown.match(/<!--\s*cover\s*-->([\s\S]*?)(?:\n---\n|$)/);
  const scope = cover ? cover[1] : markdown;
  const heading = scope.match(/^#\s+(.+?)\s*$/m);
  return heading ? heading[1].trim() : '';
}

/** 找出 Markdown 里引用的 assets/... 文件，发布前检查它们是否存在。 */
function assetReferences(markdown) {
  const refs = new Set();
  for (const match of markdown.matchAll(/!?\[[^\]]*\]\(([^)]+)\)/g)) {
    const url = match[1].trim().split(/\s+/)[0].replace(/^<|>$/g, '');
    if (url.startsWith('assets/')) refs.add(decodeURIComponent(url));
  }
  return [...refs];
}

async function exists(file) {
  try {
    await stat(file);
    return true;
  } catch (error) {
    if (error.code === 'ENOENT') return false;
    throw error;
  }
}

async function main() {
  const args = parseArgs(process.argv.slice(2));
  if (args.help) {
    usage();
    return;
  }

  const slug = args.slug;
  if (!slug) fail('缺少 --slug');
  if (!SLUG_RE.test(slug)) fail(`--slug 只能包含小写字母、数字和连字符：${slug}`);

  const projectDir = path.resolve(args.project || path.join(ROOT, '..', 'BrownieSlide'));
  const htmlName = args.html || 'BrownieSlide.html';
  const sourceHtml = path.join(projectDir, htmlName);
  const sourceAssets = path.join(projectDir, 'assets');

  if (!(await exists(sourceHtml))) fail(`找不到幻灯片：${sourceHtml}`);

  const assetsExists = await exists(sourceAssets);

  const html = await readFile(sourceHtml, 'utf8');
  const dataMatch = html.match(/<script id="data" type="application\/json">([\s\S]*?)<\/script>/);
  let markdown = '';
  if (dataMatch) {
    try {
      markdown = JSON.parse(dataMatch[1]).markdown || '';
    } catch (error) {
      fail(`无法解析 ${htmlName} 内嵌的讲稿数据：${error.message}`);
    }
  }

  const title = args.title || extractTitle(markdown) || '';
  if (!title) fail('无法从讲稿封面读取标题，请用 --title 指定');
  if (args.date && !DATE_RE.test(args.date)) fail(`--date 格式应为 YYYY-MM-DD：${args.date}`);

  const refs = assetReferences(markdown);
  if (refs.length && !assetsExists) fail(`找不到 assets 目录：${sourceAssets}`);
  const assetsRoot = path.resolve(sourceAssets);
  for (const ref of refs) {
    const assetPath = path.resolve(projectDir, ref);
    if (assetPath !== assetsRoot && !assetPath.startsWith(assetsRoot + path.sep)) {
      fail(`讲稿引用了 assets 目录之外的路径：${ref}`);
    }
    if (!(await exists(assetPath))) fail(`讲稿引用了不存在的资产：${ref}`);
  }

  const outputDir = path.join(ROOT, 'source', 'talks', slug);
  await rm(outputDir, { recursive: true, force: true });
  await mkdir(outputDir, { recursive: true });

  const outputHtml = /<title>[\s\S]*?<\/title>/i.test(html)
    ? html.replace(/<title>[\s\S]*?<\/title>/i, () => `<title>${escapeHtml(title)}</title>`)
    : html;
  await writeFile(path.join(outputDir, 'index.html'), outputHtml, 'utf8');

  if (assetsExists) {
    await cp(sourceAssets, path.join(outputDir, 'assets'), {
      recursive: true,
      filter: (source) => !['.DS_Store', '.gitkeep'].includes(path.basename(source))
    });
  }

  const dataDir = path.join(ROOT, 'source', '_data');
  const dataFile = path.join(dataDir, 'talks.json');
  let talks = [];
  if (await exists(dataFile)) {
    try {
      talks = JSON.parse(await readFile(dataFile, 'utf8'));
    } catch (error) {
      fail(`无法解析 ${dataFile}：${error.message}`);
    }
    if (!Array.isArray(talks)) fail(`${dataFile} 应当是一个数组`);
  }

  const index = talks.findIndex((talk) => talk && talk.slug === slug);
  // 更新已有讲稿时保留原日期，除非显式传了 --date。
  const date = args.date || (index >= 0 && talks[index].date) || today();
  if (index >= 0) {
    talks[index] = { ...talks[index], slug, title, date };
  } else {
    talks.push({ slug, title, date });
  }
  talks.sort((a, b) => String(b.date || '').localeCompare(String(a.date || '')));
  await mkdir(dataDir, { recursive: true });
  await writeFile(dataFile, `${JSON.stringify(talks, null, 2)}\n`, 'utf8');

  console.log(`已发布 Talk：${title}`);
  console.log(`  幻灯片：${path.relative(ROOT, path.join(outputDir, 'index.html'))}`);
  if (assetsExists) console.log(`  资产：  ${path.relative(ROOT, path.join(outputDir, 'assets'))}/`);
  console.log(`  列表：  ${path.relative(ROOT, dataFile)}`);
  console.log(`  地址：  /talks/${slug}/`);
  console.log('下一步：npm run start 预览 /talks/，再提交到 hexo-source 分支自动部署。');
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
