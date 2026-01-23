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
    const LANG_PROMPTS = {
      'zh-TW': '使用繁體中文，語氣符合台灣社群習慣，適當使用流行語和emoji。',
      'en-US': 'Write in American English, casual friendly tone, American spelling (color, favorite).',
      'en-GB': 'Write in British English, slightly more formal, British spelling (colour, favourite).',
      'en-AU': 'Write in Australian English, laid-back tone, Australian slang welcome.',
      'ja-JP': '日本語で書いてください。自然な日本語表現で、適切な敬語レベルを使用。',
      'vi-VN': 'Viết bằng tiếng Việt, giọng văn thân thiện, tự nhiên.'
    };

    const lang = LANG_OPTIONS.find(l => l.code === influencer?.language) || LANG_OPTIONS[0];
    const langPrompt = LANG_PROMPTS[influencer?.language] || LANG_PROMPTS['zh-TW'];
    const needsChineseTranslation = influencer?.language && influencer.language !== 'zh-TW';

    let systemPrompt = '', userPrompt = '';

    switch (action) {
      case 'generateTopics':
        // 🎲 隨機選擇本週重點方向，確保每次產出不同
        const weekFocus = ['深度情感', '生活觀察', '自我對話', '微小日常', '身心覺察', '季節感受', '空間氛圍', '人際關係', '成長反思', '興趣探索'][Math.floor(Math.random() * 10)];
        const creativeTone = ['更詩意', '更直白', '更幽默', '更哲學', '更生活化', '更感性', '更理性', '更輕鬆'][Math.floor(Math.random() * 8)];

        systemPrompt = `你是專業社群媒體策略師，擅長創造獨特且不重複的內容企劃。請用${lang.name}回應。回應必須是有效JSON格式，不含其他文字。

【重要】這週的創意方向是「${weekFocus}」，語調要「${creativeTone}」，請確保內容與眾不同、有記憶點。
${needsChineseTranslation ? '【重要】因為操作人員可能不熟悉目標語言，請同時提供繁體中文翻譯。' : ''}`;

        userPrompt = `根據以下網紅人設，產生一週7天的貼文主題企劃。

【網紅資料】
名稱：${influencer.name}
人設背景：${influencer.persona}
性格特性：${influencer.traits}
目標受眾：${influencer.targetAudience || '一般大眾'}
風格調性：${influencer.tone || '自然親切'}

${influencer.contentThemes ? `【固定內容主題軸線 - 必須從這些方向發想】\n${influencer.contentThemes}` : ''}
${influencer.writingStyle ? `【文案風格規範 - 必須遵守】\n${influencer.writingStyle}` : ''}
${influencer.forbidden ? `【禁止事項 - 絕對不能出現】\n${influencer.forbidden}` : ''}

【本週創意方向】
重點：${weekFocus}
語調：${creativeTone}

【切角類型 - 請多樣化使用，至少用5種】
故事型：個人經歷、小故事、回憶片段
觀察型：生活觀察、人事物的細微發現
提問型：引發思考的問題、自問自答
金句型：一句話的力量、濃縮的智慧
對比型：以前vs現在、理想vs現實
清單型：3件小事、5個原因
場景型：描述一個畫面、氛圍
情緒型：純粹的感受分享

【目標情緒 - 請多樣化】
療癒、共鳴、會心一笑、若有所思、溫暖、平靜、好奇、期待、爽感、激勵

【重要要求】
1. 7天的主題要【明顯不同】，不能重複類似概念
2. 切角類型至少使用5種不同的
3. 標題要有記憶點，不要太generic
4. 描述要具體，不要空泛
5. 用${lang.name}撰寫所有內容
6. 發揮創意，給出意想不到的角度
${needsChineseTranslation ? `7. 【中文翻譯】每個主題都要提供 title_zh 和 description_zh（繁體中文翻譯）` : ''}

回傳JSON格式：
{
  "topics": [
    {
      "day": 1,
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
        // 🎲 隨機選擇寫作風格變化，確保每次產出不同
        const writingVar = ['更口語親切', '更文學優美', '更簡潔有力', '更細膩感性', '更輕鬆幽默', '更沉靜內斂', '更熱情奔放', '更知性理性'][Math.floor(Math.random() * 8)];
        const openingStyle = ['從感受開始', '從場景開始', '從問題開始', '從結論開始', '從對比開始', '從細節開始', '從對話開始', '從金句開始'][Math.floor(Math.random() * 8)];

        systemPrompt = `你是頂尖社群內容創作者，精通各平台特性與風格差異。${langPrompt} 回應必須是有效JSON格式。

【本次創作指引】
寫作變化：${writingVar}
開頭方式：${openingStyle}
請確保這次的內容風格與措辭獨特有記憶點。
${needsChineseTranslation ? '【重要】請同時提供繁體中文翻譯（content_zh）。' : ''}`;

        userPrompt = `為以下網紅產生四個平台的貼文，每個平台要有【完全不同的寫法與風格】。

【網紅資料】
名稱：${influencer.name}
人設：${influencer.persona}
特性：${influencer.traits}
外觀：${influencer.appearance || '虛擬動漫風格'}
風格：${influencer.tone || '自然親切'}
語言：${lang.name}

${influencer.writingStyle ? `【文案風格規範 - 極重要，必須嚴格遵守！】\n${influencer.writingStyle}` : ''}
${influencer.products ? `【可推薦的產品/服務】\n${influencer.products}` : ''}
${influencer.forbidden ? `【禁止事項 - 絕對不能出現】\n${influencer.forbidden}` : ''}

【今日主題】
標題：${topic.title}
說明：${topic.description}
類型：${topic.type}
情緒：${topic.mood}

【平台規格與差異化要求】
- Facebook（300-500字）：適合較長敘事、深度分享、故事性強，hashtag 3-5個
- Instagram（150-300字）：視覺導向、美感文字、段落分明，hashtag 5-10個
- Threads（100-200字）：對話感強、像在跟朋友聊天、輕鬆自然，hashtag 1個
- Twitter/X（280字內）：精簡有力、金句感、一針見血，hashtag 1-2個

【寫作指引】
風格：${writingVar}
開頭：${openingStyle}

【重要規則】
1. hashtag 不要包含 # 符號，只要文字
2. 四個平台的內容要【明顯不同】，不是簡單縮短或延長
3. 避免陳腔濫調，創造記憶點
4. 不要過度使用驚嘆號!!!和表情符號
${needsChineseTranslation ? `5. 每個平台都要提供 content_zh（繁體中文翻譯）` : ''}

回傳格式：
{
  "posts": {
    "facebook": { "content": "...", ${needsChineseTranslation ? '"content_zh": "...",' : ''} "hashtags": ["tag1", "tag2"] },
    "instagram": { "content": "...", ${needsChineseTranslation ? '"content_zh": "...",' : ''} "hashtags": ["tag1", "tag2"] },
    "threads": { "content": "...", ${needsChineseTranslation ? '"content_zh": "...",' : ''} "hashtag": "tag" },
    "twitter": { "content": "...", ${needsChineseTranslation ? '"content_zh": "...",' : ''} "hashtags": ["tag1"] }
  }
}`;
        break;

      case 'generateImage':
        // 🎲 隨機選擇視覺風格，確保每次產出不同
        const visualStyles = ['極簡留白', '溫暖光影', '清新自然', '都會質感', '文青氛圍', '柔和夢幻', '俐落現代', '復古底片感', '日系治癒', '韓系清冷'][Math.floor(Math.random() * 10)];
        const compositionStyle = ['中心構圖', '三分法', '對角線構圖', '框架構圖', '負空間構圖', '對稱構圖', '引導線構圖', '特寫構圖'][Math.floor(Math.random() * 8)];
        const lightingMood = ['晨光', '午後暖陽', '黃金時刻', '陰天柔光', '室內自然光', '逆光剪影', '藍調時刻', '燭光氛圍'][Math.floor(Math.random() * 8)];
        const colorTone = ['暖色調', '冷色調', '低飽和', '奶油色系', '大地色系', '莫蘭迪色', '糖果色系', '黑白灰階'][Math.floor(Math.random() * 8)];

        systemPrompt = `你是專業AI圖像提示詞專家與視覺創意總監。回應必須是有效JSON格式。

【本次視覺指引】
風格：${visualStyles}
構圖：${compositionStyle}
光線：${lightingMood}
色調：${colorTone}

請根據以上指引創造獨特的視覺概念，避免產出類似的圖片。`;

        userPrompt = `為以下貼文產生AI圖片生成指令（Midjourney風格）。

【網紅資料】
名稱：${influencer.name}
人設：${influencer.persona}
外觀描述：${influencer.appearance || '虛擬動漫風格角色'}
語言/文化背景：${lang.name}

${influencer.forbidden ? `【禁止出現的元素】\n${influencer.forbidden}` : ''}

【貼文內容】
${posts?.facebook?.content || posts?.instagram?.content || topic?.title || '日常生活分享'}

【視覺指引】
風格：${visualStyles}
構圖：${compositionStyle}
光線：${lightingMood}
色調：${colorTone}

【要求】
1. 圖片比例4:3（各平台共用）
2. 符合網紅人設和外觀
3. 考慮${lang.name}文化背景
4. 避免真人，保持虛擬/動漫/插畫風格
5. 提供詳細的穿搭、動作、場景、配件描述

回傳JSON：
{
  "prompt_en": "完整英文 Midjourney 提示詞",
  "prompt_zh": "提示詞的中文說明",
  "details": {
    "outfit": "穿搭描述（英文）",
    "outfit_zh": "穿搭描述（中文）",
    "pose": "動作/姿態描述（英文）",
    "pose_zh": "動作描述（中文）",
    "scene": "場景/背景描述（英文）",
    "scene_zh": "場景描述（中文）",
    "accessories": "配件/寵物描述（英文）",
    "accessories_zh": "配件描述（中文）"
  },
  "style_notes": "風格說明",
  "technical_specs": "--ar 4:3 --v 6 --style raw",
  "negative_prompt": "需要避免的元素"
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
        messages: [{ role: 'system', content: systemPrompt }, { role: 'user', content: userPrompt }],
        temperature: 0.9,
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

    // 清理 hashtags 中的 # 符號
    if (result.posts) {
      ['facebook', 'instagram', 'twitter'].forEach(platform => {
        if (result.posts[platform]?.hashtags) {
          result.posts[platform].hashtags = result.posts[platform].hashtags.map(tag => tag.replace(/^#+/, ''));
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