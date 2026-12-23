import { recordAttachments } from './attachments';
import type { DocumentItem } from './types';

export const scenes = [
  '自然风光',
  '城市街拍',
  '花草植物',
  '动物',
  '旅行',
  '日常生活',
  '静物',
  '特殊天气',
  '建筑',
  '运动',
  '创意摄影',
  '夜景',
  '美食',
  '人像',
] as const;
export type Scene = (typeof scenes)[number];
export type Subject = Scene | '我的参考';
export interface PhotoGuide {
  id: string;
  title: string;
  label: string;
  subject: Subject;
  source?: string;
  bytes?: number;
  style?: string;
  lighting?: string;
  credit?: { author: string; slug: string; width: number; height: number };
  attachmentId?: string;
  keywords?: string;
  documentId?: string;
  position: string;
  composition: string;
  light: string;
}

const templates: PhotoGuide[] = [
  {
    id: 'top',
    title: '餐桌俯拍',
    label: '90° · 煎饺与拼盘',
    subject: '美食',
    position: '镜头朝正下方，离桌面约 50 厘米。手机与桌面平行，盘子才会是圆的。',
    composition: '让盘子占画面宽度的八成左右。小碟放左上，筷子顺着盘边摆。',
    light: '靠窗摆桌，让光从一侧进来。挪开手机和手臂的影子。',
  },
  {
    id: 'bowl',
    title: '斜拍一碗面',
    label: '45° · 面条与汤饭',
    subject: '美食',
    position: '离碗约一臂远，手机略高于碗口，向下倾斜 45°。',
    composition: '碗口对齐椭圆线，把配菜朝向镜头，留一点桌面在上方。',
    light: '让窗户在碗的斜后方。关掉偏黄的顶灯，汤面会更透亮。',
  },
  {
    id: 'detail',
    title: '酥皮特写',
    label: '近景 · 烘焙与小食',
    subject: '美食',
    position: '从约 25 厘米开始拍，慢慢靠近。画面变糊就往后退一点。',
    composition: '让食物填满大半个画面。把切面转向镜头，盘子可以只露一角。',
    light: '让光从侧面擦过表面，突出酥皮的层次。背景只保留一种颜色。',
  },
  {
    id: 'cake',
    title: '平视看层次',
    label: '平拍 · 蛋糕与饮品',
    subject: '美食',
    position: '手机放低，镜头与蛋糕中间一层齐平，离盘子约 35 厘米。',
    composition: '把层次最清楚的一面转向你，保持盘沿水平，上面留一点空白。',
    light: '选一面干净的浅色墙做背景。窗边太亮时，用白纱帘柔化光线。',
  },
  {
    id: 'half',
    title: '自然半身',
    label: '站姿 · 轻扶头发',
    subject: '人像',
    position: '相隔约 1.5 米，镜头和眼睛齐平。身体微侧，脸转回来。',
    composition: '把眼睛放在画面上方四分之一处，手轻轻扶头发，肩膀放松。',
    light: '找一面干净的墙，脸转向较亮的一侧，避开落在眼睛上的树影。',
  },
  {
    id: 'full',
    title: '松弛站姿',
    label: '全身 · 重心偏一侧',
    subject: '人像',
    position: '退后约 3 米，镜头与腰部齐平。保持手机竖直，别往下压。',
    composition: '一只手插袋，双脚轻轻交叉。脚底和头顶都留出一点空间。',
    light: '挑一条背景简单的街道，站在阴影边缘，面朝开阔处。',
  },
  {
    id: 'sit',
    title: '窗边坐姿',
    label: '坐姿 · 侧身托腮',
    subject: '人像',
    position: '坐在对方斜前方约 1.5 米，镜头稍高于眼睛。',
    composition: '身体微微前倾，手肘搭在桌上，手指轻托下巴。杯子留在前景。',
    light: '让脸斜对窗户，背景选暗一点的绿植，把视线引向人物。',
  },
  {
    id: 'turn',
    title: '回头的瞬间',
    label: '行走 · 回眸',
    subject: '人像',
    position: '在身后约 2 米处，手机拿到胸口高度。让对方慢慢往前走。',
    composition: '等对方回头看你时按快门。给视线留空，别让地平线穿过眼睛。',
    light: '选柔和的傍晚侧光，利用天空或远处的墙面简化背景。',
  },
];
export const presets = templates.map((guide): PhotoGuide => ({
  ...guide,
  source: '/studio/' + guide.id + '.webp',
}));

export const referenceCategory = '拍照参考';
export function referenceGuides(documents: DocumentItem[]): PhotoGuide[] {
  return documents
    .filter(
      (doc) => doc.category === referenceCategory && !doc.masked && doc.deletedAt === undefined,
    )
    .flatMap((doc) =>
      recordAttachments(doc)
        .filter((file) => file.type.startsWith('image/'))
        .map((file) => ({
          id: 'ref:' + file.id,
          attachmentId: file.id,
          documentId: doc.id,
          title: doc.title,
          keywords: [file.name, doc.description, ...(doc.tags ?? [])].join(' '),
          label: '我的参考',
          subject: '我的参考' as const,
          position: '先观察照片是从上方、正面还是下方拍的，调整手机高度，再前后移动。',
          composition: '对齐主体边缘和留白。滑动参考图透明度，对比取景和原图。',
          light: '看照片里阴影落在哪边，让光从相反方向照过来。移开背景里的杂物。',
        })),
    );
}

export const photoRatios = { '3:4': 3 / 4, '1:1': 1, '4:3': 4 / 3 } as const;
export type PhotoRatio = keyof typeof photoRatios;
// Match object-fit: cover in the selected viewfinder, without guide layers.
export function frameCrop(width: number, height: number, ratio: PhotoRatio = '3:4') {
  const aspect = photoRatios[ratio];
  const w = Math.min(width, height * aspect);
  const h = w / aspect;
  return { x: (width - w) / 2, y: (height - h) / 2, w, h };
}
