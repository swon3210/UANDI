# 말랑이 이모티콘 24종 생성 프롬프트

앱 안에서 쓰는 **글자 없는** 말랑이 이모티콘을 늘리기 위한 프롬프트. 8개씩 3장으로 뽑는다.
블로그·브랜딩 자산은 [`sticker-prompts.md`](./sticker-prompts.md)를 쓴다.

## 순서

1. Gemini 새 대화에 **참고 이미지**를 붙이고 시트 프롬프트를 그대로 넣는다. 시트마다 새 대화를 쓴다.
2. 비율은 **16:9**, 해상도는 **2K 이상**으로 뽑는다. 1K면 한 마리가 300px 남짓이라 360px로 늘리면서 흐려진다.
3. 아래 **고르는 기준**에 맞는 장을 골라 원본 그대로 저장한다(화면 캡처 금지).
4. 시트 아래의 명령을 돌린다. 배경 제거, 분할, 360×360 맞춤, 용량 줄이기를 한 번에 한다.
5. 미리보기에서 어두운 배경과 아바타 크기까지 확인한 뒤 `apps/web/public/brand/emoticons/README.md` 표에 추가한다.

## 고르는 기준

- 목도리 색과 털 무늬가 참고 이미지와 같다. 시트 안에서 여덟 마리의 크기와 선 굵기가 고르다.
- 배경이 마젠타 단색이고, 그림끼리 붙지 않았다.
- 글자·숫자·통화 기호가 없다. 앱이 영어와 여러 통화를 지원하므로 ₩나 $가 있으면 쓸 수 없다.
- 발가락·손 개수, 목도리 꼬리가 어색하지 않다.

한두 개만 이상하면 시트를 버리지 말고 맨 아래 **한 개만 다시 뽑기**를 쓴다.

> 배경을 마젠타로 두는 이유: Gemini의 "투명" 배경은 회색 체커보드가 그려진 불투명 그림이라, 팔 사이처럼
> 막힌 틈에 체커보드가 남는다(`mascot-splash-master.png`의 두 얼굴 사이가 그 예). 마젠타는 캐릭터에 없는
> 색이라 막힌 틈까지 안전하게 지울 수 있다.

---

## 1. 돈

참고 이미지: `assets/mascot/mascot-coral-master.png`, `apps/web/public/brand/emoticons/plain/hello.png`

| 번호 | 파일 이름      | 뜻          |
| ---- | -------------- | ----------- |
| 1    | `payday`       | 월급날      |
| 2    | `piggy-bank`   | 저금통      |
| 3    | `empty-wallet` | 텅 빈 지갑  |
| 4    | `receipt`      | 영수증 보기 |
| 5    | `calculator`   | 계산 중     |
| 6    | `splurge`      | 지름신      |
| 7    | `saved`        | 절약 성공   |
| 8    | `over-budget`  | 예산 초과   |

```text
Use the attached guinea pig image(s) as the exact character reference. Match the same face,
proportions, fur pattern, line weight and scarf. This is our own original character design,
not based on any existing character.

STYLE
- Soft Korean kawaii sticker style. Chubby round guinea pig, egg-shaped body, no visible neck,
  tiny stubby paws and feet, small rounded ears.
- Flat colors with minimal cel shading. No gradients, no fur texture, no realistic rendering.
- Uniform medium-thick warm dark-brown outline (#4A2019), never pure black.
- Eyes are small solid dark-brown ovals, small pink nose, soft pink oval blush on both cheeks.
- Fur: cream face and belly (#FBEBD9), light caramel patches on the head, ears and back (#E3B88E).
- Chunky knit CORAL scarf (#E47864) wrapped once, with one short hanging tail. Always worn.
- Every sticker has a clean solid WHITE die-cut border around its whole silhouette.

LAYOUT
- One sheet, 16:9, exactly 8 stickers in a 4-column x 2-row grid, one sticker per cell,
  all drawn at the same scale.
- Wide empty gaps between stickers. Nothing touches or crosses into a neighboring cell or the
  edge of the sheet. No grid lines, no frames, no captions.
- Small props and effects stay close to the body.
- Each sticker must stay readable at 36px: big face, clear expression, at most one or two props.

BACKGROUND
- One perfectly flat solid magenta (#FF00FF) over the whole sheet, including every gap between
  arms, body and props. No transparency, no checkerboard, no drop shadow, no floor.
- Never use magenta or purple inside the stickers.

NO TEXT
- No letters, words, numbers or currency symbols anywhere. Coins and bills are blank,
  written lines are plain squiggles, calculator keys and screens are blank.
  Only the "?" and "!" marks are allowed, and only where the list asks for them.

STICKERS (left to right, top row first)
1. sparkling happy eyes, both paws raised, a few blank gold coins falling around the head
2. hugging a small pink piggy bank, dropping one blank gold coin into it, content smile
3. holding an open empty wallet upside down, one tiny moth flying out, teary eyes
4. holding a long curling receipt with plain squiggle lines, wide shocked eyes, small sweat drop
5. pressing a small calculator with blank keys, focused face, tongue slightly out
6. starry eyes, excited open smile, carrying two plain colorful shopping bags
7. proud closed-eye smile, holding up one big blank gold coin like a medal
8. both paws on the head in panic, swirly dizzy eyes, a coin purse with a big rip at its feet
```

```bash
node scripts/mascot-emoticons.mjs <시트.png> \
  --names payday,piggy-bank,empty-wallet,receipt,calculator,splurge,saved,over-budget \
  --preview <미리보기.png>
```

---

## 2. 말랑이 반응

참고 이미지: `assets/mascot/mascot-coral-master.png`, `apps/web/public/brand/emoticons/plain/hello.png`

| 번호 | 파일 이름      | 뜻           |
| ---- | -------------- | ------------ |
| 1    | `noted`        | 메모 완료    |
| 2    | `reading-file` | 파일 읽는 중 |
| 3    | `searching`    | 찾는 중      |
| 4    | `puzzled`      | 못 알아들음  |
| 5    | `undo`         | 되돌리기     |
| 6    | `proud`        | 뿌듯         |
| 7    | `surprised`    | 깜짝         |
| 8    | `shy`          | 부끄         |

```text
Use the attached guinea pig image(s) as the exact character reference. Match the same face,
proportions, fur pattern, line weight and scarf. This is our own original character design,
not based on any existing character.

STYLE
- Soft Korean kawaii sticker style. Chubby round guinea pig, egg-shaped body, no visible neck,
  tiny stubby paws and feet, small rounded ears.
- Flat colors with minimal cel shading. No gradients, no fur texture, no realistic rendering.
- Uniform medium-thick warm dark-brown outline (#4A2019), never pure black.
- Eyes are small solid dark-brown ovals, small pink nose, soft pink oval blush on both cheeks.
- Fur: cream face and belly (#FBEBD9), light caramel patches on the head, ears and back (#E3B88E).
- Chunky knit CORAL scarf (#E47864) wrapped once, with one short hanging tail. Always worn.
- Every sticker has a clean solid WHITE die-cut border around its whole silhouette.

LAYOUT
- One sheet, 16:9, exactly 8 stickers in a 4-column x 2-row grid, one sticker per cell,
  all drawn at the same scale.
- Wide empty gaps between stickers. Nothing touches or crosses into a neighboring cell or the
  edge of the sheet. No grid lines, no frames, no captions.
- Small props and effects stay close to the body.
- Each sticker must stay readable at 36px: big face, clear expression, at most one or two props.

BACKGROUND
- One perfectly flat solid magenta (#FF00FF) over the whole sheet, including every gap between
  arms, body and props. No transparency, no checkerboard, no drop shadow, no floor.
- Never use magenta or purple inside the stickers.

NO TEXT
- No letters, words, numbers or currency symbols anywhere. Coins and bills are blank,
  written lines are plain squiggles, calculator keys and screens are blank.
  Only the "?" and "!" marks are allowed, and only where the list asks for them.

STICKERS (left to right, top row first)
1. holding a small notepad and a pencil, one paw giving a cheerful salute, bright smile
2. wearing small round glasses, reading a sheet of paper with squiggle lines held in both paws
3. looking through a big magnifying glass, one eye enlarged by the lens, curious small smile
4. head tilted to one side, blank confused eyes, tiny open mouth, one "?" above the head
5. rubbing the back of the head with one paw, sheepish smile, holding a pink eraser in the other paw
6. chest puffed out, both paws on the hips, smug closed-eye smile, two small sparkles
7. jumping slightly off the ground, round wide eyes, small open mouth, one "!" above the head
8. both paws covering strongly blushing cheeks, peeking eyes, wobbly little smile
```

```bash
node scripts/mascot-emoticons.mjs <시트.png> \
  --names noted,reading-file,searching,puzzled,undo,proud,surprised,shy \
  --preview <미리보기.png>
```

---

## 3. 커플

참고 이미지: `assets/mascot/mascot-coral-master.png` → `assets/mascot/mascot-sage-master.png` **순서대로**

| 번호 | 파일 이름         | 뜻               |
| ---- | ----------------- | ---------------- |
| 1    | `high-five`       | 하이파이브       |
| 2    | `budget-together` | 같이 가계부 보기 |
| 3    | `hearts`          | 하트             |
| 4    | `sulking`         | 토라짐           |
| 5    | `make-up`         | 화해             |
| 6    | `cheers`          | 건배             |
| 7    | `travel`          | 여행             |
| 8    | `comfort`         | 토닥토닥         |

```text
Use the attached guinea pig image(s) as the exact character reference. Match the same face,
proportions, fur pattern, line weight and scarf. This is our own original character design,
not based on any existing character.

STYLE
- Soft Korean kawaii sticker style. Chubby round guinea pig, egg-shaped body, no visible neck,
  tiny stubby paws and feet, small rounded ears.
- Flat colors with minimal cel shading. No gradients, no fur texture, no realistic rendering.
- Uniform medium-thick warm dark-brown outline (#4A2019), never pure black.
- Eyes are small solid dark-brown ovals, small pink nose, soft pink oval blush on both cheeks.
- Character A (attached image 1): cream fur (#FBEBD9) with light caramel patches (#E3B88E),
  chunky knit CORAL scarf (#E47864).
- Character B (attached image 2): white fur with caramel-brown patches (#D6AA83),
  chunky knit SAGE GREEN scarf (#52A17D).
- Both scarves are always worn. Never swap or mix the fur patterns or scarf colors.
- Every sticker has a clean solid WHITE die-cut border around its whole silhouette.

LAYOUT
- One sheet, 16:9, exactly 8 stickers in a 4-column x 2-row grid, one sticker per cell,
  all drawn at the same scale.
- Wide empty gaps between stickers. Nothing touches or crosses into a neighboring cell or the
  edge of the sheet. No grid lines, no frames, no captions.
- Small props and effects stay close to the body.
- Each sticker must stay readable at 36px: big face, clear expression, at most one or two props.

BACKGROUND
- One perfectly flat solid magenta (#FF00FF) over the whole sheet, including every gap between
  arms, body and props. No transparency, no checkerboard, no drop shadow, no floor.
- Never use magenta or purple inside the stickers.

NO TEXT
- No letters, words, numbers or currency symbols anywhere. Coins and bills are blank,
  written lines are plain squiggles, calculator keys and screens are blank.
  Only the "?" and "!" marks are allowed, and only where the list asks for them.

TWO CHARACTERS
- Every sticker shows both A and B. In every sticker they overlap or touch each other and share
  ONE continuous white border, so each pair is a single sticker.

STICKERS (left to right, top row first)
1. A and B giving each other a high five, both laughing
2. A and B sitting cheek to cheek, looking at one open notebook with squiggle lines
3. A and B cheek to cheek with closed happy eyes, together holding one big coral heart
4. A and B sitting back to back with their backs touching, puffed cheeks, looking away
5. A and B hugging tightly, small happy tears, relieved smiles
6. A and B clinking two mugs of orange juice, cheerful open smiles, shoulders touching
7. A and B side by side with shoulders touching, wearing straw hats, sharing one small suitcase
8. A looking sad with one tear, B hugging A with one arm and patting A on the head
```

```bash
node scripts/mascot-emoticons.mjs <시트.png> \
  --names high-five,budget-together,hearts,sulking,make-up,cheers,travel,comfort \
  --preview <미리보기.png>
```

---

## 한 개만 다시 뽑기

시트를 뽑은 **같은 대화**에 이어서 넣는다. `<...>`만 바꾼다.

```text
Redraw only sticker <번호> from the sheet as a single image, 1:1, one sticker centered with wide
empty margins. Keep the character, scale, outline, colors, white border, flat solid magenta
(#FF00FF) background and the no-text rule exactly the same.
Fix this: <고칠 점. 예: the scarf must be coral, not red>
```

```bash
node scripts/mascot-emoticons.mjs <그림.png> --grid 1x1 --names <파일 이름> --force
```

시트에서 그 칸만 빼고 저장하려면 `--names`의 해당 자리에 `-`를 적는다.

## 스크립트가 알려 주는 것

| 메시지                                    | 할 일                                                                 |
| ----------------------------------------- | --------------------------------------------------------------------- |
| 배경이 흰색에 가까워…                     | 흰 테두리와 구분이 안 된다. 마젠타 배경으로 다시 뽑는다               |
| 옆 칸과 붙어 있어요                       | 그림 간격을 넓혀 다시 뽑는다                                          |
| 떨어진 그림이 2개 있어 한 장으로 합쳤어요 | 커플이 떨어져 그려졌으면 그대로 써도 된다. 아니면 `--grid`를 확인한다 |
| 늘려서 흐릴 수 있어요                     | 더 큰 해상도로 뽑는다                                                 |
| 마젠타 테가 남거나 그림이 파였을 때       | `--tolerance`를 올리거나(기본 60) 내린다                              |
