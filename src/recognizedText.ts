export type RecipeText = { title: string; ingredients: string; steps: string };

function key(value: string) {
  return value.normalize('NFKC').replace(/\s+/g, '').toLowerCase();
}

// Chinese OCR can insert spaces between characters of a single word.
export function joinChineseWords(text: string) {
  return text.replace(/([\u3400-\u9fff])[ \t]+(?=[\u3400-\u9fff])/g, '$1');
}

export function appendRecognizedText(existing: string, pages: string[]) {
  const seen = new Set(existing.split(/\n\s*\n/).map(key));
  const additions: string[] = [];
  for (const page of pages) {
    const clean = page.trim();
    const normalized = key(clean);
    if (!normalized || seen.has(normalized)) continue;
    seen.add(normalized);
    additions.push(clean);
  }
  return additions.length ? [existing.trim(), ...additions].filter(Boolean).join('\n\n') : existing;
}

export function newLines(existing: string[], incoming: string[]) {
  const seen = new Set(existing.map(key));
  return incoming
    .map((line) => line.trim())
    .filter((line) => {
      const normalized = key(line);
      if (!normalized || seen.has(normalized)) return false;
      seen.add(normalized);
      return true;
    });
}

const ingredientsHeading =
  /^(?:食材(?:清单|准备)?|配料(?:表)?|用料|原料|材料|主料|辅料|调料|调味料)(?:\s*[:：]\s*|\s+|$)/;
const stepHeading =
  /^(?:制作步骤|步骤|烹饪步骤|制作方法|做法(?:步骤)?|烹饪方法|操作步骤)(?:\s*[:：]\s*|\s+|$)/;
const stepNumber =
  /^(?:(?:第\s*)?[一二三四五六七八九十\d]+\s*步|步骤\s*\d+|[（(]\d+[)）]|\d+\s*[、.．)）](?!\d))\s*[:：、.．]?\s*/;
const quantity =
  /(?:\d+(?:\.\d+)?|半)\s*(?:kg|ml|g|克|斤|毫升|个|勺|根|片|颗|枚|只|把|杯|块)|适量|少许/i;

// Keep the raw OCR text available in the review dialog. These are only suggestions.
export function parseRecipeText(text: string): RecipeText {
  const lines = text
    .split(/\r?\n/)
    .map((line) =>
      joinChineseWords(
        line
          .trim()
          .replace(/【([^】]+)】/g, '$1：')
          .replace(/：\s*[:：]/g, '：'),
      ),
    )
    .filter(Boolean);
  const ingredients: string[] = [];
  const steps: string[] = [];
  let section: 'start' | 'ingredients' | 'steps' = 'start';
  let title = '';
  for (let line of lines) {
    if (ingredientsHeading.test(line)) {
      section = 'ingredients';
      line = line.replace(ingredientsHeading, '').trim();
    } else if (stepNumber.test(line)) {
      section = 'steps';
    } else if (stepHeading.test(line)) {
      section = 'steps';
      line = line.replace(stepHeading, '').trim();
    } else if (section === 'start') {
      if (quantity.test(line)) section = 'ingredients';
      else if (!title && line.length <= 40) {
        title = line.replace(/^(菜名|名称)\s*[:：]\s*/, '');
        continue;
      } else section = 'steps';
    }
    if (!line) continue;
    if (section === 'ingredients') ingredients.push(...line.split(/[，,、；;]/));
    else steps.push(line.replace(stepNumber, ''));
  }
  return {
    title,
    ingredients: newLines([], ingredients).join('\n'),
    steps: steps
      .map((line) => line.trim())
      .filter(Boolean)
      .join('\n'),
  };
}
