import { scenes } from './photoGuides';
import { sceneLessons, type Lesson } from './sceneLessons';
import { searchTerms } from './library';
import collection from './photoCollection.json';
import type { PhotoGuide, Subject } from './photoGuides';

const lessons: Record<string, Lesson> = {
  ...sceneLessons,
  俯拍摆盘: [
    '美食',
    '手机举到餐桌正上方，镜头朝下，四个角尽量与桌面平行。',
    '先摆主盘，再沿盘沿放餐具。用网格对齐直线，把碎屑挪出画面。',
    '让光从左右两侧之一照进来，站到另一边，避开手机的影子。',
  ],
  斜拍上桌: [
    '美食',
    '在座位上稍微起身，从桌面上方约 45° 往下拍。',
    '近处留一点盘沿，远处放杯子或餐具。调整高度，直到看清主菜的顶面和侧面。',
    '坐在窗边，让侧后方的光勾出食物边缘，反光太强时转一下盘子。',
  ],
  平视层次: [
    '美食',
    '蹲低一些，让镜头接近食物中间一层，再慢慢抬高。',
    '挑层次最清楚的一面朝向手机，保持桌沿水平，让背景离食物远一点。',
    '用窗边散射光拍出侧面纹理，暗面放张白纸补光。',
  ],
  手持互动: [
    '美食',
    '请同伴拿起食物，手机离手约一臂远，先对着食物调整距离。',
    '手从画面边缘伸入，指尖放松，别挡住食物最有特色的部分。',
    '找干净的墙面或远景，手和食物一起移到明亮的阴影里。',
  ],
  饮品时刻: [
    '美食',
    '从杯口斜上方开始试，想强调杯身就放低手机，想拍杯中图案就向下俯拍。',
    '保留完整杯沿，把杯柄转到一侧。倒饮料时，给上方的水流留位置。',
    '靠窗侧拍，稍微转动杯子，让亮边落在杯子一侧。',
  ],
  细节特写: [
    '美食',
    '从约 25 厘米外逐步靠近，画面发虚就退回一点。',
    '选一处切面、果皮或酥皮作为主角，边缘大胆裁掉，画面里只留一两个重点。',
    '让光线贴着表面照过来，放大明暗变化，关掉直射闪光灯。',
  ],
  明暗与色彩: [
    '美食',
    '先找到颜色反差最大的背景，再移动手机，避开桌面边缘。',
    '只保留一组主色和衬色。把最鲜亮的食物放在暗处旁边。',
    '只用一扇窗的光，试着在背光面立一块深色纸板，让阴影更明显。',
  ],
  极简留白: [
    '美食',
    '比平时退后半步，把桌面或背景纸的空白也拍进来。',
    '只摆一份主食物，试着把它移到网格交点，多留出一块连贯的空白。',
    '选均匀的散射光。白背景太亮时，拉一层薄窗帘。',
  ],
  下厨瞬间: [
    '美食',
    '站在操作台侧面，避开热锅、刀具和蒸汽，先定好构图。',
    '拍下翻动、撒料或刚出锅的一刻。把手、工具和食材放在同一条视线上。',
    '选择明亮的操作台，让动作更清晰，避免身体挡住主光源。',
  ],
  亚洲餐桌: [
    '美食',
    '单碗面从斜上方拍，多碟菜先试正上方。移动位置，避开碗沿遮挡。',
    '先挑一个主碗，配菜围着它排。让筷子指向主菜，给汤面留出亮部。',
    '让侧光照出食材光泽。汤面映出灯泡时，左右移半步。',
  ],
  自然半身: [
    '人像',
    '离对方约一到两米，镜头放到眼睛高度。请对方稍微侧身，脸转回来。',
    '让肩膀放松，眼睛靠近上方三分线。试着说句话，在回应时按快门。',
    '找明亮的阴影处，让脸朝向开阔的一侧，眼睛里会有小亮点。',
  ],
  站姿穿搭: [
    '人像',
    '后退至能装下想拍的范围，镜头放到胸口或腰部高度，手机保持竖直。',
    '让重心落在一条腿上，另一条腿向前半步。一只手轻碰衣角或放进口袋。',
    '用简洁的墙面衬托衣服，避免头后出现树枝或路牌。',
  ],
  坐姿倚靠: [
    '人像',
    '先蹲到和对方视线差不多高，再向侧面移动一点。',
    '身体离开椅背一点，把手放在膝盖、桌上或脸旁。避免正对镜头伸腿。',
    '找靠窗座位，脸稍微转向窗户，注意窗框影子别落在眼睛上。',
  ],
  面部特写: [
    '人像',
    '镜头与眼睛齐平，保持约一米距离。有条件可用系统相机的长焦。',
    '以靠近镜头的眼睛为重点。朝视线方向多留一点空间，留意下巴边缘。',
    '让脸缓慢转向亮处，观察鼻影和眼睛里的反光。',
  ],
  手和道具: [
    '人像',
    '从半身距离开始，先让对方自然拿起手边的东西，再调整手机高度。',
    '给手一个动作，扶帽、拨发、捧杯都可以。指尖放松，别挡住双眼。',
    '选光线柔和的位置，注意手的影子和眼镜反光。',
  ],
  环境光影: [
    '人像',
    '先找到有明暗变化的地方，让人站在交界处，手机向亮面移动一点。',
    '用窗框、枝叶或墙影围出人物。试试侧脸，给光照进来的方向留空间。',
    '观察光落在脸上的位置，前后挪半步，对比柔光和硬光的区别。',
  ],
  旅行远景: [
    '人像',
    '后退几步，把周围环境一并收进画面。用网格拉平地平线。',
    '先找到风景里的线条，再把人放在线条交点。试试背影、走动或看向远方。',
    '清晨和傍晚轮廓更明显。选择与人物衣服颜色不同的背景。',
  ],
  双人合照: [
    '人像',
    '退后到能看清所有人的动作，让大家到手机的距离尽量接近。',
    '把头部高度错开一点，试试互看、靠肩或并排走，在互动中连拍几张。',
    '让每个人都处在同一片光里，避免有人脸亮、有人脸暗。',
  ],
  创意构图: [
    '人像',
    '从正面拍一张，再换一个明显不同的高度或角度。',
    '找一个视觉重点，比如大片纯色、对称线条、前景遮挡或局部动作。',
    '利用橱窗、色墙或夕阳制造色差，让人物轮廓与背景分开。',
  ],
};
// Classify the exercise taught by the topic, independent of the photograph's caption.
export const compositionPractice: Record<string, string[]> = {
  三分法: [
    '极简留白',
    '自然半身',
    '旅行远景',
    '山谷层次',
    '都市天际线',
    '咖啡时光',
    '落日余晖',
    '日出晨光',
    '狗狗日常',
  ],
  对称: ['湖泊溪流', '门窗立面', '空间纵深', '雨中街景'],
  引导线: [
    '海岸浪花',
    '林间旷野',
    '车流轨迹',
    '在路上',
    '水上出行',
    '空间纵深',
    '仰拍线条',
    '枝叶纹理',
    '雪地光影',
  ],
  留白: [
    '极简留白',
    '野外观察',
    '户外动感',
    '雪地光影',
    '色彩实验',
    '夜色灯火',
    '街头瞬间',
    '站姿穿搭',
  ],
  前景层次: [
    '平视层次',
    '斜拍上桌',
    '山谷层次',
    '云雾层次',
    '目的地印象',
    '居家一角',
    '店内时光',
    '环境光影',
  ],
  局部特写: ['细节特写', '面部特写', '花瓣微距', '雨后水滴', '抽象纹理', '猫咪神态'],
  平铺: ['俯拍摆盘', '桌面布置', '随身物件'],
};
export const galleryTopics = Object.keys(collection);
type Entry = {
  id: string;
  title: string;
  author: string;
  slug: string;
  width: number;
  height: number;
  bytes: number;
  style: string;
  lighting: string;
  keywords?: string;
};
const rows: Record<string, Entry[]> = collection;
export const photographs: PhotoGuide[] = galleryTopics.flatMap((label) => {
  const [subject, position, composition, light] = lessons[label];
  const practice = Object.keys(compositionPractice)
    .filter((k) => compositionPractice[k].includes(label))
    .join(' ');
  return rows[label].map(({ id, title, bytes, style, lighting, keywords, ...credit }) => ({
    id: 'burst:' + id,
    title,
    subject,
    label,
    position,
    composition,
    light,
    credit,
    bytes,
    style,
    lighting,
    keywords: [keywords, practice].join(' '),
    source: '/gallery/' + id + '.webp',
  }));
});

export function topicsFor(subject: Subject) {
  return galleryTopics.filter((topic) => lessons[topic][0] === subject);
}

function interleave(groups: PhotoGuide[][]) {
  const list: PhotoGuide[] = [];
  for (let row = 0; row < Math.max(0, ...groups.map((group) => group.length)); row++) {
    for (const group of groups) if (group[row]) list.push(group[row]);
  }
  return list;
}
export function rotate(list: PhotoGuide[], offset: number) {
  if (!list.length || !offset) return list;
  const first = offset % list.length;
  return [...list.slice(first), ...list.slice(0, first)];
}
export function explorePhotos(subject: Subject, topic: string, offset: number) {
  const groups = topicsFor(subject)
    .filter((key) => !topic || topic === key)
    .map((key) => photographs.filter((item) => item.label === key));
  return rotate(interleave(groups), offset);
}
export const inspiration = interleave(scenes.map((scene) => explorePhotos(scene, '', 0)));

// Describe the subject in the frame. Shared lesson text can mention things absent from a shot.
const photoTags: [RegExp, string][] = [
  [/窗边|窗台|窗下|窗外|靠窗|窗光|窗影|窗户|的窗/, '靠窗 窗边 窗户'],
  [/回头|回望|回眸|回身/, '回头 回眸'],
  [/靠墙|倚墙|倚着.*墙/, '靠墙 倚墙'],
  [/侧脸|侧颜|侧面/, '侧脸 侧颜'],
  [/坐姿|侧坐|坐下|盘坐|坐在/, '坐着 坐姿'],
  [/站姿|站立|站在/, '站姿 站着'],
  [/人像/, '人物 拍人 肖像'],
  [/双人合照/, '合影 合照'],
  [/旅行|旅游/, '旅行 旅游 旅拍'],
  [/海边|沙滩|海岸浪花/, '海边 海滩 沙滩 大海'],
  [/日落|黄昏/, '落日 夕阳 晚霞 日落 黄昏'],
  [/雨天|雨中街景/, '下雨 雨天 雨景'],
  [/雪地光影|雪景/, '下雪 雪天 冬天'],
  [/街道|街头|车流|城市|马路/, '街道 街拍 马路'],
  [/咖啡馆/, '咖啡店 咖啡厅'],
  [/自然风光/, '风景 山水'],
  [/猫咪|狗狗/, '萌宠 宠物'],
  [/夜色灯火/, '夜晚 夜景'],
  [/运动/, '体育'],
  [/花草植物/, '花卉 绿植'],
  [/美食/, '食物 拍菜'],
  [/俯拍/, '平铺 顶拍 俯视 90度'],
  [/斜拍/, '45度 45°'],
  [/平视|平拍/, '平拍 平视'],
  [/蛋糕|甜品|甜点|马卡龙|甜甜圈|冰淇淋|华夫饼|松饼|饼干/, '甜品 甜点'],
  [/咖啡|拉花|手冲|浓缩|法压壶/, '咖啡'],
  [/意面|拌面|汤面|拉面/, '面条'],
  [/饮品|饮料|冰饮|暖饮/, '饮料 饮品'],
  [/草莓|苹果|西瓜|樱桃|葡萄|木瓜|青柠|柑橘|莓果|无花果/, '水果'],
];

const searchIndex = new WeakMap<PhotoGuide, string>();
export function searchPhotos(guides: PhotoGuide[], query: string) {
  const terms = searchTerms(
    query
      .normalize('NFKC')
      .trim()
      .replace(/(.+)拍照$/, '$1')
      .replace(
        /(三分法|对称|引导线|留白|平铺|日落|日出|海边|雨天|夜晚|雪天|街道|海滩|人像|咖啡馆|天空|夕阳|背影|特写|猫咪|狗狗|夜景|风景|城市|街拍|黑白|花草|旅拍|落日|沙滩|暖调|冷调)/g,
        ' $1 ',
      ),
  );
  if (!terms.length) return guides;
  return guides.filter((guide) => {
    const existing = searchIndex.get(guide);
    if (existing) return terms.every((term) => existing.includes(term));
    const { credit, title, label, subject, keywords } = guide;
    const caption = [
      title,
      label,
      subject,
      keywords,
      guide.style,
      guide.lighting,
      credit &&
        (credit.width > credit.height
          ? '横幅 横构图'
          : credit.width === credit.height
            ? '方形'
            : '竖幅 竖构图'),
    ].join(' ');
    const tags = photoTags.filter(([match]) => match.test(caption)).map(([, tag]) => tag);
    const kind = credit ? '实拍' : guide.attachmentId ? '导入' : 'AI 轮廓模板';
    const text = [caption, kind, credit?.author, credit?.slug.replaceAll('-', ' '), ...tags]
      .join(' ')
      .normalize('NFKC')
      .toLowerCase();
    searchIndex.set(guide, text);
    return terms.every((term) => text.includes(term));
  });
}
