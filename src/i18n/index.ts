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
  'background.title': 'Page background',
  'background.mode': 'Background type',
  'background.white': 'White',
  'background.transparent': 'Transparent',
  'background.image': 'Background image',
  'background.photoFill': 'Fill with photo colors',
  'background.add': 'Add background image',
  'background.replace': 'Replace background image',
  'background.reading': 'Loading background image…',
  'background.blur': 'Gaussian blur (mm)',
  'background.invalidFile': 'Choose a background image the editor can read.',
  'auto.mode': 'Layout shape',
  'auto.templateMode': 'Template',
  'auto.rectangleMode': 'Rectangle · Full photos',
  'auto.textMode': 'Text outline · Full photos',
  'auto.polygonMode': 'Polygon · Full photos',
  'auto.arrangementSettings': 'Layout settings',
  'auto.order': 'Photo order',
  'auto.automatic': 'Automatic',
  'auto.ordered': 'Keep selection order',
  'auto.singleColumn': 'Single column',
  'auto.singleRow': 'Single row',
  'auto.gap': 'Photo spacing (mm)',
  'auto.uniformity': 'Size uniformity',
  'auto.preferredPhoto': 'Give a photo more space',
  'auto.noPreferredPhoto': 'Equal priority',
  'auto.outlineText': 'Outline text',
  'auto.outlineSize': 'Text size',
  'auto.polygonShape': 'Editable polygon',
  'auto.vertex': 'Vertex {index}',
  'auto.addVertex': 'Add vertex',
  'auto.removeVertex': 'Remove selected vertex',
  'auto.resetPolygon': 'Reset polygon',
  'auto.repeat': 'Repeat photos to fill the outline',
  'auto.another': 'Try another layout',
  'auto.invalidPage': 'Adjust the page dimensions or print margins to make room for the layout.',
  'auto.invalidText': 'Use larger text or fewer characters to give the outline room for photos.',
  'auto.invalidPolygon': 'Move the vertices to give the polygon room for photos and keep its edges from crossing.',
  'auto.noSpace': 'Reduce the photo spacing or put fewer photos on each page.',
  'auto.noAlternative': 'Try a different spacing or photo order to see more layouts.',
  'auto.maximum': 'Maximum photos per page',
  'auto.photos': 'Photos in selection order',
  'auto.templates': 'Available templates',
  'auto.selectAll': 'Select all',
  'auto.photo': 'Photo {index}',
  'auto.earlier': 'Move {name} earlier',
  'auto.later': 'Move {name} later',
  'auto.template': '{name} ({count} photos)',
  'auto.noTemplates': 'Select a template with a photo count within the page limit.',
  'auto.previewCount': 'Pages to add ({count})',
  'auto.pagePhotos': 'Page {page} · Photos ({count})',
  'auto.preview': 'Preview pages',
  'auto.apply': 'Add to album',

  'print.settings': 'Print settings',
  'print.guides': 'Print guides',
  'print.safeMargin': 'Safe margin (mm)',
  'print.bindingMargin': 'Binding margin (mm)',
  'print.bindingEdge': 'Binding edge',
  'print.left': 'Left',
  'print.right': 'Right',
  'print.marginsTooLarge': 'The margins must leave space for content on each finished page.',
  'print.fillBleed': 'Fill to bleed edge',
  'print.unlockToFill': 'Unlock frames to extend this photo to the bleed edge.',

  'export.title': 'Export',
  'export.format': 'Output format',
  'export.cmyk': 'CMYK (print, TIFF)',
  'export.rgb': 'RGB (PNG)',
  'export.pdfRgb': 'Full album PDF (RGB)',
  'export.pdfCmyk': 'Full album PDF (CMYK)',
  'export.pdfPages': 'Export all {count} pages with trim and bleed boxes.',
  'export.resolution': 'Resolution (DPI)',
  'export.output': 'Output:',
  'export.inclBleed': 'incl. {bleed} mm bleed',
  'export.iccProfile': 'CMYK output ICC profile',
  'export.iccMatrix': 'Using matrix CMYK separation.',
  'export.iccLoading': 'Checking {name}…',
  'export.iccActive': 'Using {name}',
  'export.iccClear': 'Use matrix CMYK',
  'export.iccRequired': 'Select the print shop’s CMYK output profile.',
  'export.iccRemove': 'Remove profile',
  'export.iccError.invalid': '“{name}” is not a readable ICC profile.',
  'export.iccError.colorSpace': '“{name}” uses a color space other than CMYK.',
  'export.iccError.transform': '“{name}” cannot be used as an sRGB-to-CMYK output profile.',
  'export.iccError.read': 'Could not load “{name}”.',
  'export.exporting': 'Exporting…',
  'export.failed': 'Export failed: {msg}',

  'preflight.title': 'Print checks',
  'preflight.minimumPpi': 'Minimum photo resolution (PPI)',
  'preflight.location': 'Page {pages} · {name}',
  'preflight.missing': 'The original photo is missing or unreadable. Relink it before exporting.',
  'preflight.empty': 'This photo frame is empty.',
  'preflight.resolution': 'Effective resolution is {ppi} PPI.',
  'preflight.allowEmpty': 'Leave the listed empty frames blank',
  'preflight.continue': 'Export with warnings',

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
  'background.title': '页面背景',
  'background.mode': '背景类型',
  'background.white': '白色',
  'background.transparent': '透明',
  'background.image': '背景图片',
  'background.photoFill': '照片颜色填充',
  'background.add': '添加背景图片',
  'background.replace': '更换背景图片',
  'background.reading': '正在读取背景图片…',
  'background.blur': '高斯模糊（毫米）',
  'background.invalidFile': '请选择可以读取的背景图片。',
  'auto.mode': '排版形状',
  'auto.templateMode': '模板',
  'auto.rectangleMode': '矩形 · 保留原图',
  'auto.textMode': '文字轮廓 · 保留原图',
  'auto.polygonMode': '多边形 · 保留原图',
  'auto.arrangementSettings': '排版设置',
  'auto.order': '照片顺序',
  'auto.automatic': '自动排列',
  'auto.ordered': '保持选择顺序',
  'auto.singleColumn': '单列',
  'auto.singleRow': '单行',
  'auto.gap': '照片间距（毫米）',
  'auto.uniformity': '尺寸均匀度',
  'auto.preferredPhoto': '优先放大的照片',
  'auto.noPreferredPhoto': '同等优先',
  'auto.outlineText': '轮廓文字',
  'auto.outlineSize': '文字大小',
  'auto.polygonShape': '可编辑多边形',
  'auto.vertex': '顶点 {index}',
  'auto.addVertex': '增加顶点',
  'auto.removeVertex': '删除选中顶点',
  'auto.resetPolygon': '恢复正多边形',
  'auto.repeat': '重复使用照片填充轮廓',
  'auto.another': '换一种排版',
  'auto.invalidPage': '请调整页面尺寸或印刷边距，为排版留出空间。',
  'auto.invalidText': '请放大文字或减少字数，为照片留出空间。',
  'auto.invalidPolygon': '请调整顶点，留出放置照片的空间，并保持各边互不相交。',
  'auto.noSpace': '请减小照片间距，或减少每页的照片数。',
  'auto.noAlternative': '可调整间距或照片顺序，查看更多排版。',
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

  'print.settings': '印刷设置',
  'print.guides': '印刷参考线',
  'print.safeMargin': '安全距离（毫米）',
  'print.bindingMargin': '装订边距离（毫米）',
  'print.bindingEdge': '装订位置',
  'print.left': '左侧',
  'print.right': '右侧',
  'print.marginsTooLarge': '安全距离和装订边距离需要为每张成品页留出内容区域。',
  'print.fillBleed': '铺满出血区域',
  'print.unlockToFill': '解除相框锁定后，可以将这张照片铺到出血外沿。',

  'export.title': '导出',
  'export.format': '输出格式',
  'export.cmyk': 'CMYK（打印，TIFF）',
  'export.rgb': 'RGB（PNG）',
  'export.pdfRgb': '整册 PDF（RGB）',
  'export.pdfCmyk': '整册 PDF（CMYK）',
  'export.pdfPages': '导出全部 {count} 页并写入成品框和出血框。',
  'export.resolution': '分辨率 (DPI)',
  'export.output': '输出：',
  'export.inclBleed': '含 {bleed} 毫米出血',
  'export.iccProfile': 'CMYK 输出 ICC 配置',
  'export.iccMatrix': '使用矩阵分色。',
  'export.iccLoading': '正在检查 {name}…',
  'export.iccActive': '使用 {name}',
  'export.iccClear': '使用矩阵分色',
  'export.iccRequired': '请选择印厂提供的 CMYK 输出配置。',
  'export.iccRemove': '移除配置',
  'export.iccError.invalid': '无法读取「{name}」中的 ICC 配置。',
  'export.iccError.colorSpace': '请选择 CMYK 配置。「{name}」使用了其他颜色空间。',
  'export.iccError.transform': '无法使用「{name}」将 sRGB 转换为 CMYK。',
  'export.iccError.read': '无法加载「{name}」。',
  'export.exporting': '导出中…',
  'export.failed': '导出失败：{msg}',

  'preflight.title': '印前检查',
  'preflight.minimumPpi': '照片最低有效分辨率（PPI）',
  'preflight.location': '第 {pages} 页 · {name}',
  'preflight.missing': '原图缺失或无法读取，请重新关联原图后导出。',
  'preflight.empty': '此相框尚未放入照片。',
  'preflight.resolution': '有效分辨率为 {ppi} PPI。',
  'preflight.allowEmpty': '将列出的空相框留白',
  'preflight.continue': '确认提示并导出',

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
