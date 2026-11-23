import { create } from 'zustand';

export type Lang = 'en' | 'zh';

const LANG_KEY = 'splicing-album:lang';

function defaultLang(): Lang {
  try {
    return navigator.language?.toLowerCase().startsWith('zh') ? 'zh' : 'en';
  } catch {
    return 'en';
  }
}

function readLang(): Lang {
  try {
    const v = localStorage.getItem(LANG_KEY);
    return v === 'zh' || v === 'en' ? v : defaultLang();
  } catch {
    return 'en';
  }
}

type Dict = Record<string, string>;

const en: Dict = {
  'common.cancel': 'Cancel',
  'common.save': 'Save',
  'common.delete': 'Delete',
  'common.clear': 'Clear',

  'brand': 'Splicing Album',

  'toolbar.addPhoto': '+ Add Photo',
  'toolbar.template': 'Template',
  'toolbar.new': 'New',
  'toolbar.addSlot': '+ Slot',
  'toolbar.apply': 'Apply…',
  'toolbar.optBuiltIn': 'Built-in',
  'toolbar.optMine': 'My templates',
  'toolbar.save': 'Save',
  'toolbar.saveTitle': 'Save current layout as a template',
  'toolbar.import': 'Import',
  'toolbar.exportTpl': 'Export',
  'toolbar.canvas': 'Canvas (mm / dpi)',
  'toolbar.bleed': 'Bleed (mm)',
  'toolbar.lockFrames': '🔓 Lock frames',
  'toolbar.framesLocked': '🔒 Frames locked',
  'toolbar.undo': 'Undo',
  'toolbar.redo': 'Redo',
  'toolbar.saveDoc': 'Save Project',
  'toolbar.open': 'Open Project',
  'toolbar.export': 'Export…',
  'toolbar.language': 'Language',

  'project.restoring': 'Restoring local draft…',
  'project.savedAt': 'Draft saved {time}',
  'project.saving': 'Saving draft…',
  'project.draftFailed': 'Local draft unavailable. {msg}',
  'project.saveFailed': 'Could not save project. {msg}',
  'project.missingPhoto': 'This layer is missing its original photo.',
  'project.relinkPhoto': 'Relink original photo',
  'project.relinkFailed': 'Could not relink photo. {msg}',
  'project.exportMissingPhoto': 'Relink the original photo for {name} before exporting.',

  'layers.title': 'Layers',
  'layers.unnamed': 'Untitled',
  'layers.addTitle': '+ Title',
  'layers.addCaption': '+ Caption',
  'layers.textRole.title': 'Title',
  'layers.textRole.caption': 'Caption',
  'layers.textValue': 'Text',
  'layers.fontSizePt': 'Font size (pt)',
  'layers.textColor': 'Text color',
  'layers.empty': 'No layers yet. Add a photo.',
  'layers.bringForward': 'Bring forward',
  'layers.sendBackward': 'Send backward',
  'layers.opacity': 'Opacity',
  'layers.fit': 'Fit',
  'layers.fitCover': 'Cover',
  'layers.fitContain': 'Contain',
  'layers.rotation': 'Rotation',
  'layers.rotateLeft': 'Rotate −90°',
  'layers.rotateRight': 'Rotate +90°',
  'layers.resetRotation': 'Reset',
  'layers.emptySlotHint': 'Empty slot — select it, then “Add Photo” to fill.',

  'library.title': 'Library',
  'library.clearTitle': 'Clear library',
  'library.import': '+ Import images',
  'library.empty': 'Import images here, then drag a thumbnail onto a template slot.',
  'library.remove': 'Remove from library',
  'library.dragHint': '{w}×{h} — drag to a slot',
  'library.search': 'Search filenames',
  'library.filter': 'Filter by use',
  'library.all': 'All photos',
  'library.used': 'Used',
  'library.unused': 'Unused',
  'library.noMatches': 'No photos match these filters.',
  'library.unnamed': 'Unnamed photo',
  'library.useCount': 'Uses: {count}',
  'library.location': 'Page {pages} · {name}',
  'library.removePhoto': 'Remove {name}',
  'library.emptyPicker': 'Import photos to choose one for this frame.',
  'library.pickPhoto': 'Choose {name}',

  'canvas.zoomOut': 'Zoom out',
  'canvas.zoomIn': 'Zoom in',
  'canvas.framesLocked': 'Frames locked',
  'canvas.choosePhoto': 'Choose photo',
  'canvas.replacePhoto': 'Replace photo',

  'pages.title': 'Album pages',
  'pages.addPage': '+ Page',
  'pages.addSpread': '+ Spread',
  'pages.duplicate': 'Duplicate',
  'pages.earlier': 'Move earlier',
  'pages.later': 'Move later',
  'pages.view': 'Page view',
  'pages.both': 'Both pages',
  'pages.left': 'Left page',
  'pages.right': 'Right page',
  'pages.page': 'Page {first}',
  'pages.range': 'Pages {first}–{last}',

  'auto.title': 'Auto layout',
  'auto.maximum': 'Maximum photos per page',
  'auto.photos': 'Photos in selection order',
  'auto.templates': 'Available templates',
  'auto.selectAll': 'Select all',
  'auto.photo': 'Photo {index}',
  'auto.earlier': 'Move {name} earlier',
  'auto.later': 'Move {name} later',
  'auto.template': '{name} ({count} photos)',
  'auto.noTemplates': 'Select a template with a photo count within the page limit.',
  'auto.previewCount': '{count} pages to add',
  'auto.pagePhotos': 'Page {page} · {count} photos',
  'auto.preview': 'Preview pages',
  'auto.apply': 'Add to album',

  'export.title': 'Export',
  'export.colorMode': 'Color mode',
  'export.cmyk': 'CMYK (print, TIFF)',
  'export.rgb': 'RGB (PNG)',
  'export.resolution': 'Resolution (DPI)',
  'export.output': 'Output:',
  'export.inclBleed': 'incl. {bleed} mm bleed',
  'export.cmykNote':
    'CMYK separation via matrix/UCR (offline). ICC-managed lcms-wasm is the documented upgrade path.',
  'export.exporting': 'Exporting…',
  'export.failed': 'Export failed: {msg}',

  'saveTpl.title': 'Save Template',
  'saveTpl.name': 'Name',
  'saveTpl.placeholder': 'My Template',
  'saveTpl.summary': '{count} slot(s) · {wmm}×{hmm}mm @ {dpi} DPI ({wpx}×{hpx}px)',
  'saveTpl.note': 'Saved to this app and added to the Template list (persists across restarts).',
  'saveTpl.addSlotFirst': 'Add at least one slot first.',

  'alert.invalidTemplate': 'Invalid template: {msg}',
  'alert.invalidDocument': 'Invalid document: {msg}',
};

const zh: Dict = {
  'common.cancel': '取消',
  'common.save': '保存',
  'common.delete': '删除',
  'common.clear': '清空',

  'brand': '拼图相册',

  'toolbar.addPhoto': '+ 添加图片',
  'toolbar.template': '模板',
  'toolbar.new': '新建',
  'toolbar.addSlot': '+ 框位',
  'toolbar.apply': '应用…',
  'toolbar.optBuiltIn': '内置',
  'toolbar.optMine': '我的模板',
  'toolbar.save': '保存模板',
  'toolbar.saveTitle': '将当前排版保存为模板',
  'toolbar.import': '导入',
  'toolbar.exportTpl': '导出',
  'toolbar.canvas': '画布 (毫米 / DPI)',
  'toolbar.bleed': '出血 (毫米)',
  'toolbar.lockFrames': '🔓 锁定框位',
  'toolbar.framesLocked': '🔒 框位已锁定',
  'toolbar.undo': '撤销',
  'toolbar.redo': '重做',
  'toolbar.saveDoc': '保存项目',
  'toolbar.open': '打开项目',
  'toolbar.export': '导出…',
  'toolbar.language': '语言',

  'project.restoring': '正在恢复本地草稿…',
  'project.savedAt': '草稿已保存于 {time}',
  'project.saving': '正在保存草稿…',
  'project.draftFailed': '本地草稿不可用。{msg}',
  'project.saveFailed': '项目保存失败。{msg}',
  'project.missingPhoto': '此图层缺少原图。',
  'project.relinkPhoto': '重新关联原图',
  'project.relinkFailed': '照片关联失败。{msg}',
  'project.exportMissingPhoto': '请先为图层 {name} 重新关联原图，再导出。',

  'layers.title': '图层',
  'layers.unnamed': '未命名',
  'layers.addTitle': '+ 标题',
  'layers.addCaption': '+ 图注',
  'layers.textRole.title': '标题',
  'layers.textRole.caption': '图注',
  'layers.textValue': '文字',
  'layers.fontSizePt': '字号（磅）',
  'layers.textColor': '文字颜色',
  'layers.empty': '暂无图层，请添加图片。',
  'layers.bringForward': '上移一层',
  'layers.sendBackward': '下移一层',
  'layers.opacity': '不透明度',
  'layers.fit': '适配',
  'layers.fitCover': '填充',
  'layers.fitContain': '适应',
  'layers.rotation': '旋转',
  'layers.rotateLeft': '逆时针 90°',
  'layers.rotateRight': '顺时针 90°',
  'layers.resetRotation': '复原',
  'layers.emptySlotHint': '空框位——选中后点“添加图片”填充。',

  'library.title': '图库',
  'library.clearTitle': '清空图库',
  'library.import': '+ 导入图片',
  'library.empty': '在此导入图片，再将缩略图拖到模板框位中。',
  'library.remove': '从图库移除',
  'library.dragHint': '{w}×{h} — 拖到框位',
  'library.search': '搜索文件名',
  'library.filter': '按使用情况筛选',
  'library.all': '全部照片',
  'library.used': '已使用',
  'library.unused': '未使用',
  'library.noMatches': '没有符合筛选条件的照片。',
  'library.unnamed': '未命名照片',
  'library.useCount': '使用 {count} 次',
  'library.location': '第 {pages} 页 · {name}',
  'library.removePhoto': '移除 {name}',
  'library.emptyPicker': '导入照片后，可以选择一张放入当前相框。',
  'library.pickPhoto': '选择 {name}',

  'canvas.zoomOut': '缩小',
  'canvas.zoomIn': '放大',
  'canvas.framesLocked': '框位已锁定',
  'canvas.choosePhoto': '选择照片',
  'canvas.replacePhoto': '更换照片',

  'pages.title': '相册页',
  'pages.addPage': '+ 页面',
  'pages.addSpread': '+ 跨页',
  'pages.duplicate': '复制',
  'pages.earlier': '移到前面',
  'pages.later': '移到后面',
  'pages.view': '页面视图',
  'pages.both': '双页',
  'pages.left': '左侧页',
  'pages.right': '右侧页',
  'pages.page': '第 {first} 页',
  'pages.range': '第 {first} 至 {last} 页',

  'auto.title': '自动排版',
  'auto.maximum': '每页最多照片数',
  'auto.photos': '顺序与选图',
  'auto.templates': '可用模板',
  'auto.selectAll': '全选照片',
  'auto.photo': '照片 {index}',
  'auto.earlier': '将 {name} 移到前面',
  'auto.later': '将 {name} 移到后面',
  'auto.template': '{name}（{count} 张）',
  'auto.noTemplates': '请选择相框数量在每页上限以内的模板。',
  'auto.previewCount': '准备添加 {count} 页',
  'auto.pagePhotos': '第 {page} 页 · {count} 张照片',
  'auto.preview': '预览页面',
  'auto.apply': '加入相册',

  'export.title': '导出',
  'export.colorMode': '颜色模式',
  'export.cmyk': 'CMYK（打印，TIFF）',
  'export.rgb': 'RGB（PNG）',
  'export.resolution': '分辨率 (DPI)',
  'export.output': '输出：',
  'export.inclBleed': '含 {bleed} 毫米出血',
  'export.cmykNote': 'CMYK 分色采用矩阵/UCR（离线）。基于 ICC 的 lcms-wasm 为后续升级方案。',
  'export.exporting': '导出中…',
  'export.failed': '导出失败：{msg}',

  'saveTpl.title': '保存模板',
  'saveTpl.name': '名称',
  'saveTpl.placeholder': '我的模板',
  'saveTpl.summary': '{count} 个框位 · {wmm}×{hmm} 毫米 @ {dpi} DPI（{wpx}×{hpx} 像素）',
  'saveTpl.note': '将保存到本应用并加入模板列表（重启后保留）。',
  'saveTpl.addSlotFirst': '请先添加至少一个框位。',

  'alert.invalidTemplate': '模板无效：{msg}',
  'alert.invalidDocument': '文档无效：{msg}',
};

const dicts: Record<Lang, Dict> = { en, zh };

function format(s: string, vars?: Record<string, string | number>): string {
  if (!vars) return s;
  let out = s;
  for (const k of Object.keys(vars)) {
    out = out.split(`{${k}}`).join(String(vars[k]));
  }
  return out;
}

interface I18nState {
  lang: Lang;
  setLang(lang: Lang): void;
}

export const useI18n = create<I18nState>((set) => ({
  lang: readLang(),
  setLang: (lang) => {
    try {
      localStorage.setItem(LANG_KEY, lang);
    } catch {
      /* ignore */
    }
    set({ lang });
  },
}));

/** Non-reactive translator for use in event handlers / alerts. */
export function t(key: string, vars?: Record<string, string | number>): string {
  const lang = useI18n.getState().lang;
  return format(dicts[lang][key] ?? en[key] ?? key, vars);
}

/** Reactive translator hook — components re-render when the language changes. */
export function useT() {
  const lang = useI18n((s) => s.lang);
  const setLang = useI18n((s) => s.setLang);
  const tt = (key: string, vars?: Record<string, string | number>) =>
    format(dicts[lang][key] ?? en[key] ?? key, vars);
  return { t: tt, lang, setLang };
}
