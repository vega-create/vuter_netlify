exports.handler = async (event) => {
  const headers = {
    'Access-Control-Allow-Origin': '*',
    'Access-Control-Allow-Headers': 'Content-Type',
    'Access-Control-Allow-Methods': 'POST, OPTIONS',
    'Content-Type': 'application/json'
  };

  if (event.httpMethod === 'OPTIONS') {
    return { statusCode: 200, headers, body: '' };
  }

  if (event.httpMethod !== 'POST') {
    return { statusCode: 405, headers, body: JSON.stringify({ error: 'Method not allowed' }) };
  }

  try {
    const { action, influencer, topic, posts } = JSON.parse(event.body);
    const OPENAI_API_KEY = process.env.OPENAI_API_KEY;

    if (!OPENAI_API_KEY) {
      return { statusCode: 500, headers, body: JSON.stringify({ error: 'API Key not configured' }) };
    }

    const LANG_OPTIONS = [
      { code: 'zh-TW', name: '繁體中文' }, { code: 'en-US', name: '美式英文' },
      { code: 'en-GB', name: '英式英文' }, { code: 'en-AU', name: '澳洲英文' },
      { code: 'ja-JP', name: '日文' }, { code: 'vi-VN', name: '越南語' }
    ];

    const lang = LANG_OPTIONS.find(l => l.code === influencer?.language) || LANG_OPTIONS[0];
    // 判斷是否需要中文翻譯（當目標語言不是中文時）
    const needsChineseTranslation = lang.code !== 'zh-TW';

    let systemPrompt = '', userPrompt = '';

    switch (action) {
      case 'generateTopics':
        // 隨機選擇本週重點方向
        const weekFocus = ['深度情感', '生活觀察', '自我對話', '微小日常', '身心覺察', '季節感受', '空間氛圍'][Math.floor(Math.random() * 7)];
        const creativeTone = ['更詩意', '更直白', '更幽默', '更哲學', '更生活化', '更感性'][Math.floor(Math.random() * 6)];

        systemPrompt = `你是專業社群媒體策略師，擅長創造獨特且不重複的內容企劃。請用${lang.name}回應。回應必須是有效JSON格式，不含其他文字。

【重要】這週的創意方向是「${weekFocus}」，語調要「${creativeTone}」，請確保內容與之前不同。
${needsChineseTranslation ? '【重要】因為操作人員可能不熟悉目標語言，請同時提供繁體中文翻譯。' : ''}`;

        userPrompt = `根據以下網紅人設，產生一週7天的貼文主題企劃。

【網紅資料】
名稱：${influencer.name}
人設背景：${influencer.persona}
性格特性：${influencer.traits}
目標受眾：${influencer.targetAudience || '一般大眾'}
風格調性：${influencer.tone || '自然親切'}

${influencer.contentThemes ? `【固定內容主題軸線 - 必須從這些方向發想】
${influencer.contentThemes}` : ''}

${influencer.writingStyle ? `【文案風格規範 - 必須遵守】
${influencer.writingStyle}` : ''}

${influencer.forbidden ? `【禁止事項 - 絕對不能出現】
${influencer.forbidden}` : ''}

【本週創意方向】
重點：${weekFocus}
語調：${creativeTone}

【切角類型 - 請多樣化使用】
故事型：個人經歷、小故事、回憶片段
觀察型：生活觀察、人事物的細微發現
提問型：引發思考的問題、自問自答
金句型：一句話的力量、濃縮的智慧
對比型：以前vs現在、理想vs現實
清單型：3件小事、5個原因
場景型：描述一個畫面、氛圍
情緒型：純粹的感受分享

【目標情緒 - 請多樣化】
療癒、共鳴、會心一笑、若有所思、溫暖、平靜、好奇、期待

【重要要求】
1. 7天的主題要【明顯不同】，不能重複類似概念
2. 切角類型至少使用5種不同的
3. 標題要有記憶點，不要太generic
4. 描述要具體，不要空泛
5. 用${lang.name}撰寫所有內容
6. 發揮創意，給出意想不到的角度
${needsChineseTranslation ? `7. 【中文翻譯】每個主題都要提供 title_zh 和 description_zh（繁體中文翻譯），讓不懂${lang.name}的人也能理解` : ''}

回傳JSON格式：
{
  "topics": [
    {
      "day": "週一",
      "title": "主題標題（${lang.name}，要有記憶點）",
      ${needsChineseTranslation ? '"title_zh": "主題標題的繁體中文翻譯",' : ''}
      "description": "主題描述與切角說明（${lang.name}，50字內）",
      ${needsChineseTranslation ? '"description_zh": "描述的繁體中文翻譯",' : ''}
      "type": "切角類型",
      "mood": "目標情緒",
      "visualDirection": "適合的視覺畫面方向（一句話）"
    }
  ]
}`;
        break;

      case 'generatePosts':
        // 隨機選擇寫作風格變化
        const writingVar = ['更口語', '更文學', '更簡潔', '更細膩', '更輕鬆', '更沉靜'][Math.floor(Math.random() * 6)];
        const openingStyle = ['從感受開始', '從場景開始', '從問題開始', '從結論開始', '從對比開始', '從細節開始'][Math.floor(Math.random() * 6)];

        systemPrompt = `你是頂尖社群內容創作者，精通各平台特性與風格差異。請用${lang.name}撰寫貼文內容。回應必須是有效JSON格式。

【本次創作指引】
寫作變化：${writingVar}
開頭方式：${openingStyle}
請確保這次的內容風格與措辭跟之前不同。

${needsChineseTranslation ? '【重要】因為操作人員可能不熟悉目標語言，請同時提供繁體中文翻譯，讓他們能理解貼文內容。' : ''}`;

        userPrompt = `為以下網紅產生四個平台的貼文，每個平台要有【完全不同的寫法與風格】。

【網紅資料】
名稱：${influencer.name}
人設：${influencer.persona}
特性：${influencer.traits}
風格：${influencer.tone || '自然親切'}
語言：${lang.name}

${influencer.writingStyle ? `【文案風格規範 - 極重要，必須嚴格遵守！】
${influencer.writingStyle}` : ''}

${influencer.forbidden ? `【禁止事項 - 絕對不能出現的內容】
${influencer.forbidden}` : ''}

【今日主題】
標題：${topic.title}
描述：${topic.description}
切角：${topic.type}
情緒：${topic.mood}

【本次創作變化】
風格：${writingVar}
開頭：${openingStyle}

【四平台風格要求】

🟦 Facebook：
- 風格：沉穩、有層次、有留白感，像一段成熟的生活筆記
- 字數：200-350字
- 內容：描寫「今天為什麼選擇這樣過」，不說教，只分享內在思考，有「靜靜自我整理」的感覺
- 語氣：溫和、成熟、克制，不使用驚嘆號，幾乎不用emoji
- 結構變化：可以是「觀察→感受→想法」或「問題→思考→釋然」或「場景→情緒→體悟」
- Hashtag：4-5個，放在最後

🟪 Instagram：
- 風格：極簡、有美感、有留白，像配合照片的情緒文字
- 字數：50-90字
- 內容：用很少句子說出「今天的選擇」，重視感受不重視邏輯，有畫面感，每句都可單獨成為金句
- 語氣：不用驚嘆號，最多1個emoji，留白感很重要
- 句型變化：可以是短句、可以是問句、可以是未完成的句子
- Hashtag：4-5個，放在最後

🧵 Threads：
- 風格：像對自己說話，也像跟少數同頻的人分享
- 字數：70-120字
- 內容：比IG多一點情緒，比FB少一點結構，有「我在整理自己」的感覺，可有輕微自我對話
- 語氣：不用驚嘆號，最多1個溫和emoji，不勵志不教人
- 變化：可以是碎念、可以是自問自答、可以是突然的領悟
- Hashtag：只要1個，放在【文案最前面】

🐦 X (Twitter)：
- 風格：極簡、有重量，像一句成熟的觀察
- 字數：40-60字
- 內容：單一觀點，像一句思考過的結論，不解釋背景，不討好讀者
- 語氣：不用驚嘆號，不用emoji，像一句沉靜但有力的句子
- 變化：可以是觀察、可以是反問、可以是矛盾的並列
- Hashtag：2-3個，放在最後

【極重要規則】
1. 四個平台的內容必須【明顯不同】，不能只是改幾個字
2. 每個平台要符合該平台的閱讀習慣
3. 要有人設的獨特性格，不能像AI模板
4. 如果有提供「文案風格規範」，必須嚴格遵守（例如不用驚嘆號、少用emoji等）
5. 如果有「禁止事項」，絕對不能出現相關內容
6. 【避免陳腔濫調】不要用「在這個...」「其實...」「突然發現...」等常見開頭
7. 【創造記憶點】每篇要有一個讓人想截圖的句子
${needsChineseTranslation ? `8. 【中文翻譯】每個平台都要提供 content_zh（繁體中文翻譯），讓不懂${lang.name}的人也能理解貼文內容` : ''}

回傳JSON格式（hashtags 陣列裡面只放純文字標籤，不要包含 # 符號）：
{
  "posts": {
    "facebook": { 
      "content": "${lang.name}貼文內容（不含hashtag）", 
      ${needsChineseTranslation ? '"content_zh": "繁體中文翻譯（讓員工理解內容）",' : ''}
      "hashtags": ["標籤1", "標籤2", "標籤3"] 
    },
    "instagram": { 
      "content": "${lang.name}貼文內容（不含hashtag）", 
      ${needsChineseTranslation ? '"content_zh": "繁體中文翻譯",' : ''}
      "hashtags": ["lifestyle", "daily", "mood", "aesthetic"] 
    },
    "threads": { 
      "hashtag": "純文字標籤不含#",
      "content": "${lang.name}貼文內容",
      ${needsChineseTranslation ? '"content_zh": "繁體中文翻譯"' : ''}
    },
    "twitter": { 
      "content": "${lang.name}貼文內容（不含hashtag）", 
      ${needsChineseTranslation ? '"content_zh": "繁體中文翻譯",' : ''}
      "hashtags": ["thoughts", "life"] 
    }
  }
}`;
        break;

      case 'generateImage':
        // 隨機選擇視覺風格變化
        const visualStyles = ['極簡留白', '溫暖光影', '清新自然', '都會質感', '文青氛圍', '柔和夢幻', '俐落現代', '復古底片感'][Math.floor(Math.random() * 8)];
        const compositionStyle = ['中心構圖', '三分法', '對角線構圖', '框架構圖', '負空間構圖', '對稱構圖'][Math.floor(Math.random() * 6)];
        const lightingMood = ['晨光', '午後暖陽', '黃金時刻', '陰天柔光', '室內自然光', '逆光剪影'][Math.floor(Math.random() * 6)];
        const colorTone = ['暖色調', '冷色調', '低飽和', '奶油色系', '大地色系', '黑白灰階'][Math.floor(Math.random() * 6)];
        const cameraAngle = ['自拍視角（手持感）', '朋友拍攝（自然互動）', '俯拍視角', '平視eye-level', '特寫鏡頭', '遠景全身'][Math.floor(Math.random() * 6)];
        const photoMood = ['精心擺拍', '自然抓拍', '生活隨拍', '藝術感'][Math.floor(Math.random() * 4)];

        systemPrompt = `你是專業AI圖像提示詞專家與視覺創意總監。你需要產生【極度詳細、精準】的圖片生成指令。
回應必須是有效JSON格式。

【本次視覺指引】
風格：${visualStyles}
構圖：${compositionStyle}
光線：${lightingMood}
色調：${colorTone}
視角：${cameraAngle}
感覺：${photoMood}

請根據以上指引創造獨特的視覺概念，產出非常詳細的圖片描述。`;

        userPrompt = `為以下貼文產生【超詳細】的AI圖片生成指令。

【網紅資料】
名稱：${influencer.name}
人設：${influencer.persona}
外觀描述：${influencer.appearance || '未設定，請根據人設合理想像'}
語言/文化背景：${lang.name}

${influencer.forbidden ? `【禁止事項 - 圖片絕對不能出現】
${influencer.forbidden}` : ''}

【貼文主題】
標題：${topic.title}
描述：${topic.description}
情緒：${topic.mood}

【貼文內容參考】
Facebook：${posts?.facebook?.content?.substring(0, 150) || ''}
Instagram：${posts?.instagram?.content?.substring(0, 100) || ''}

【本次視覺方向】
風格：${visualStyles}
構圖：${compositionStyle}
光線：${lightingMood}
色調：${colorTone}
視角：${cameraAngle}
感覺：${photoMood}

【詳細圖片要求 - 請務必詳細描述以下每一項】

1️⃣ 【人物服裝】必須詳細描述：
   - 衣服款式（T恤/襯衫/毛衣/洋裝/外套等）
   - 衣服顏色（具體色名，如「米白/象牙白/奶油白」而非只說「白色」）
   - 衣服材質（棉質/絲綢/針織/牛仔/亞麻等）
   - 衣服風格（休閒/正式/運動/波西米亞/極簡等）
   - 是否有圖案或細節（純色/條紋/格紋/印花/刺繡等）

2️⃣ 【配件搭配】必須列出：
   - 飾品（項鍊/耳環/戒指/手鍊/手錶等，描述材質和款式）
   - 頭飾（帽子/髮帶/髮夾/眼鏡/太陽眼鏡等）
   - 包包（手提包/後背包/側背包/帆布袋等）
   - 其他配件（圍巾/領帶/腰帶等）

3️⃣ 【動作姿勢】必須詳細描述：
   - 整體姿態（站姿/坐姿/躺姿/蹲姿/倚靠等）
   - 手的位置和動作（托腮/拿東西/放口袋/比手勢/撥頭髮等）
   - 頭的角度（正面/側面45度/微微低頭/抬頭望向遠方等）
   - 身體朝向（面對鏡頭/側身/背影/四分之三側面等）
   - 表情和眼神（微笑/沉思/看鏡頭/看遠方/閉眼/大笑等）

4️⃣ 【拍攝感覺】必須說明：
   - 是自拍還是被拍？
   - 如果是自拍：手機/相機位置、手臂角度、是否有自拍桿
   - 如果是被拍：攝影師距離感、是否有互動、candid還是posed
   - 是精心擺拍還是自然抓拍的感覺？

5️⃣ 【寵物描述】（如果主題相關或人設有提到）：
   - 寵物種類（狗/貓/兔子/鳥等）
   - 品種特徵（柴犬/英短/布偶/金毛等）
   - 毛色描述（橘白相間/全黑/奶茶色/虎斑等）
   - 寵物動作（趴著/坐著/玩耍/看鏡頭/睡覺等）
   - 寵物與人的互動（被抱著/在腿上/在旁邊玩/一起看窗外等）

6️⃣ 【場景環境】必須描述：
   - 具體地點（咖啡廳角落/臥室窗邊/公園長椅/街道轉角等）
   - 背景元素（植物/書架/窗戶/牆面顏色/裝飾品等）
   - 環境氛圍（整潔/溫馨/文藝/都會/慵懶等）
   - 季節感（春天花草/夏日陽光/秋天落葉/冬日暖爐）
   - 時間感（早晨/午後/黃昏/夜晚）

7️⃣ 【手持或周邊物件】：
   - 手持物品（咖啡杯/書本/手機/相機/花束等，描述顏色款式）
   - 桌上物品（如果有桌子的話）
   - 裝飾性物品

【創意要求】
- 畫面要有故事感，不要太刻板
- 可以用隱喻、象徵、氛圍來表達主題
- 避免太常見的 stock photo 感覺
- 整體乾淨明亮，符合品牌調性

【回傳JSON格式】
{
  "prompt_en": "超詳細英文提示詞，必須包含以上所有元素的具體描述。格式範例：A young woman in her mid-20s wearing a cream-colored oversized cotton cardigan over a simple white t-shirt, paired with high-waisted light blue jeans. She has small gold hoop earrings and a delicate layered gold necklace. Her hair is loosely tied in a low ponytail with a few strands framing her face. She's sitting sideways on a wooden chair by a large window, her right elbow resting on the windowsill, chin gently propped on her palm, gazing thoughtfully outside with a soft, contemplative expression. Warm golden hour sunlight streams through sheer white curtains, casting soft shadows on her face. A small beige tabby cat is curled up contentedly on her lap, eyes half-closed. On the windowsill sits a white ceramic mug of coffee and an open paperback book. The room has white walls with a minimalist bookshelf partially visible in the background, potted plants on the shelf. Shot from a slightly elevated angle as if a close friend is capturing an intimate, candid moment. The overall mood is peaceful, introspective, and warmly lit...",
  "prompt_zh": "非常詳細的中文說明，讓完全不懂英文的人也能100%理解這張圖的畫面，包含：人物穿什麼、戴什麼配件、什麼姿勢動作、什麼表情、在什麼地方、周圍有什麼東西、光線如何、整體什麼感覺",
  "style_notes": "風格說明與設計理念",
  "visual_concept": "視覺概念：用一句話描述這張圖要傳達什麼感覺",
  "outfit_details": {
    "top": "上身：具體描述衣服款式、顏色、材質",
    "bottom": "下身：具體描述褲子/裙子款式、顏色",
    "footwear": "鞋子：款式、顏色（如果會入鏡）",
    "accessories": ["配件1：具體描述", "配件2：具體描述", "配件3：具體描述"],
    "color_scheme": "整體色彩搭配說明"
  },
  "pose_details": {
    "body_position": "身體姿態詳細描述",
    "hand_gesture": "手部動作詳細描述",
    "head_angle": "頭部角度",
    "facial_expression": "表情描述",
    "eye_direction": "眼神方向",
    "camera_perspective": "拍攝視角（自拍/他拍/俯拍等）",
    "photo_feeling": "照片感覺（擺拍/抓拍/自然等）"
  },
  "pet_details": {
    "included": true或false,
    "type": "寵物種類",
    "breed": "品種",
    "color": "毛色描述",
    "action": "寵物動作",
    "interaction": "與人物的互動方式"
  },
  "scene_details": {
    "location": "場景地點",
    "background_elements": ["背景元素1", "背景元素2", "背景元素3"],
    "props": ["道具/物件1", "道具/物件2"],
    "lighting": "光線詳細描述",
    "time_of_day": "時間感",
    "season": "季節感",
    "mood": "氛圍感覺"
  },
  "text_overlay": {
    "main": "主標文字建議",
    "sub": "副標文字建議"
  },
  "technical_specs": "--ar 4:5 --v 6.1 --style raw --s 250",
  "negative_prompt": "避免元素：雜亂文字、錯字、手指錯誤、過度商業感、stock photo感、過度修圖感、不自然姿勢、畸形肢體等"
}`;
        break;

      default:
        return { statusCode: 400, headers, body: JSON.stringify({ error: 'Invalid action' }) };
    }

    const response = await fetch('https://api.openai.com/v1/chat/completions', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'Authorization': `Bearer ${OPENAI_API_KEY}` },
      body: JSON.stringify({
        model: 'gpt-4o',
        messages: [
          { role: 'system', content: systemPrompt },
          { role: 'user', content: userPrompt }
        ],
        temperature: 0.85,
        max_tokens: 4000
      })
    });

    const data = await response.json();
    if (data.error) {
      return { statusCode: 500, headers, body: JSON.stringify({ error: data.error.message }) };
    }

    const content = data.choices?.[0]?.message?.content || '';
    let result;
    try {
      result = JSON.parse(content.replace(/```json|```/g, '').trim());
    } catch (e) {
      result = { raw: content };
    }

    // 清理 hashtags 中的 # 符號（雙重保險）
    if (result.posts) {
      ['facebook', 'instagram', 'twitter'].forEach(platform => {
        if (result.posts[platform]?.hashtags) {
          result.posts[platform].hashtags = result.posts[platform].hashtags.map(
            tag => tag.replace(/^#+/, '')
          );
        }
      });
      if (result.posts.threads?.hashtag) {
        result.posts.threads.hashtag = result.posts.threads.hashtag.replace(/^#+/, '');
      }
    }

    return { statusCode: 200, headers, body: JSON.stringify(result) };
  } catch (error) {
    return { statusCode: 500, headers, body: JSON.stringify({ error: error.message }) };
  }
};