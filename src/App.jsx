import React, { useState, useEffect, useCallback } from 'react';

const CONFIG = {
  API_ENDPOINT: '/.netlify/functions/gpt',
  GOOGLE_SCRIPT_URL: 'https://script.google.com/macros/s/AKfycbwJeeQbeL9wnsZcpckMJrRrP_x18DFALwnvcK2lmJzPhwxbYdbA1zBtfdZTLqjPo_Mi/exec'
};

// Google Sheets 雲端資料服務
const CloudService = {
  scriptUrl: CONFIG.GOOGLE_SCRIPT_URL,

  setScriptUrl(url) {
    this.scriptUrl = url;
  },

  async request(action, data = {}) {
    if (!this.scriptUrl) return { success: false, error: '未設定 Google Apps Script URL', offline: true };
    try {
      const response = await fetch(this.scriptUrl, {
        method: 'POST',
        headers: { 'Content-Type': 'text/plain' },
        body: JSON.stringify({ action, ...data })
      });
      const result = await response.json();
      return { success: true, ...result };
    } catch (e) {
      console.error('Cloud request error:', e);
      return { success: false, error: e.message, offline: true };
    }
  },

  // 使用者
  async login(username, password) {
    return this.request('login', { username, password });
  },
  async register(username, password, name) {
    return this.request('register', { username, password, name });
  },
  async getUsers() {
    return this.request('getUsers');
  },

  // 網紅
  async getInfluencers(userId) {
    return this.request('getInfluencers', { userId });
  },
  async saveInfluencer(influencer) {
    return this.request('saveInfluencer', { influencer });
  },
  async updateInfluencer(influencer) {
    return this.request('updateInfluencer', { influencer });
  },
  async deleteInfluencer(id) {
    return this.request('deleteInfluencer', { id });
  },

  // 貼文記錄
  async savePosts(postData) {
    return this.request('savePosts', { postData });
  },
  async getPostsHistory(userId) {
    return this.request('getPostsHistory', { userId });
  },

  // 主題庫
  async saveTopics(topicsData) {
    return this.request('saveTopics', { topicsData });
  },
  async getSavedTopics(userId, influencerId) {
    return this.request('getSavedTopics', { userId, influencerId });
  },
  async deleteTopic(topicId) {
    return this.request('deleteTopic', { topicId });
  }
};

// 本地儲存（離線備份）
const LocalStorage = {
  getData: () => JSON.parse(localStorage.getItem('vtuber_data') || '{"users":[{"id":"1","username":"demo","password":"demo123","name":"測試用戶"}],"influencers":[]}'),
  saveData: (d) => localStorage.setItem('vtuber_data', JSON.stringify(d)),
  getInfluencers: (uid) => LocalStorage.getData().influencers?.filter(i => i.userId === uid) || [],
  saveInfluencer(inf) { const d = this.getData(); const n = { ...inf, id: inf.id || Date.now().toString() }; d.influencers = [...(d.influencers || []), n]; this.saveData(d); return n; },
  updateInfluencer(inf) { const d = this.getData(); d.influencers = d.influencers?.map(i => i.id === inf.id ? inf : i); this.saveData(d); },
  deleteInfluencer(id) { const d = this.getData(); d.influencers = d.influencers?.filter(i => i.id !== id); this.saveData(d); }
};

// 整合服務（優先雲端，離線時用本地）
const StorageService = {
  isOnline: () => !!CloudService.scriptUrl,

  async login(username, password) {
    if (CloudService.scriptUrl) {
      const result = await CloudService.login(username, password);
      if (result.success && result.user) return result;
      if (result.offline) {
        // 離線模式：用本地資料
        const d = LocalStorage.getData();
        const user = d.users?.find(x => x.username === username && x.password === password);
        return user ? { success: true, user, offline: true } : { success: false, error: '帳號或密碼錯誤' };
      }
      return result;
    }
    // 沒設定雲端：用本地
    const d = LocalStorage.getData();
    const user = d.users?.find(x => x.username === username && x.password === password);
    return user ? { success: true, user, offline: true } : { success: false, error: '帳號或密碼錯誤' };
  },

  async register(username, password, name) {
    if (CloudService.scriptUrl) {
      const result = await CloudService.register(username, password, name);
      if (result.success) {
        // 同步到本地
        const d = LocalStorage.getData();
        d.users = [...(d.users || []), result.user];
        LocalStorage.saveData(d);
      }
      return result;
    }
    // 本地註冊
    const d = LocalStorage.getData();
    if (d.users?.find(x => x.username === username)) return { success: false, error: '帳號已存在' };
    const user = { id: Date.now().toString(), username, password, name };
    d.users = [...(d.users || []), user];
    LocalStorage.saveData(d);
    return { success: true, user, offline: true };
  },

  async getInfluencers(userId) {
    if (CloudService.scriptUrl) {
      const result = await CloudService.getInfluencers(userId);
      if (result.success && result.influencers) {
        return result.influencers;
      }
    }
    return LocalStorage.getInfluencers(userId);
  },

  async saveInfluencer(inf) {
    const newInf = { ...inf, id: Date.now().toString() };
    if (CloudService.scriptUrl) {
      const result = await CloudService.saveInfluencer(newInf);
      if (result.success) {
        LocalStorage.saveInfluencer(newInf);
        return result.influencer || newInf;
      }
    }
    return LocalStorage.saveInfluencer(newInf);
  },

  async updateInfluencer(inf) {
    if (CloudService.scriptUrl) {
      await CloudService.updateInfluencer(inf);
    }
    LocalStorage.updateInfluencer(inf);
  },

  async deleteInfluencer(id) {
    if (CloudService.scriptUrl) {
      await CloudService.deleteInfluencer(id);
    }
    LocalStorage.deleteInfluencer(id);
  },

  async savePosts(postData) {
    if (CloudService.scriptUrl) {
      return CloudService.savePosts(postData);
    }
    return { success: false, offline: true };
  }
};

const LANGUAGE_OPTIONS = [
  { code: 'zh-TW', name: '繁體中文', flag: '🇹🇼', desc: '台灣繁體中文' },
  { code: 'en-US', name: '美式英文', flag: '🇺🇸', desc: 'American English' },
  { code: 'en-GB', name: '英式英文', flag: '🇬🇧', desc: 'British English' },
  { code: 'en-AU', name: '澳洲英文', flag: '🇦🇺', desc: 'Australian English' },
  { code: 'ja-JP', name: '日文', flag: '🇯🇵', desc: '日本語' },
  { code: 'vi-VN', name: '越南語', flag: '🇻🇳', desc: 'Tiếng Việt' },
];

const GPTService = {
  async callAPI(action, data) {
    const r = await fetch(CONFIG.API_ENDPOINT, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ action, ...data }) });
    const result = await r.json();
    if (result.error) throw new Error(result.error);
    return result;
  },
  generateWeeklyTopics: (inf) => GPTService.callAPI('generateTopics', { influencer: inf }),
  generatePlatformPosts: (inf, topic) => GPTService.callAPI('generatePosts', { influencer: inf, topic }),
  generateImagePrompt: (inf, topic, posts) => GPTService.callAPI('generateImage', { influencer: inf, topic, posts })
};

// CSS styles as a string
const cssStyles = `
  @import url('https://fonts.googleapis.com/css2?family=Noto+Sans+TC:wght@300;400;500;600;700&display=swap');
  * { margin: 0; padding: 0; box-sizing: border-box; }
  body { font-family: 'Noto Sans TC', sans-serif; background: #0a0a0f; color: #fff; }
  @keyframes spin { to { transform: rotate(360deg); } }
  input:focus, textarea:focus, select:focus { border-color: #6366f1 !important; outline: none; }
  button { cursor: pointer; }
  button:hover { opacity: 0.9; }
  ::placeholder { color: #666; }
`;

function LoginPage({ onLogin, error, setError }) {
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);

  const handleLogin = useCallback(async () => {
    if (!username || !password) { setError('請輸入帳號密碼'); return; }
    setLoading(true);
    const r = await StorageService.login(username, password);
    setLoading(false);
    if (r.success) { onLogin(r.user); } else { setError(r.error); }
  }, [username, password, onLogin, setError]);

  const inputStyle = { background: '#1a1a24', border: '1px solid #2a2a3a', borderRadius: 12, padding: '14px 16px', fontSize: 15, color: '#fff', width: '100%', outline: 'none' };
  const btnStyle = { background: 'linear-gradient(135deg, #6366f1, #a855f7)', border: 'none', borderRadius: 12, padding: '16px 28px', fontSize: 16, fontWeight: 600, color: '#fff', width: '100%', cursor: 'pointer' };

  return (
    <div style={{ minHeight: '100vh', display: 'flex', alignItems: 'center', justifyContent: 'center', background: '#0a0a0f' }}>
      <div style={{ background: '#13131a', border: '1px solid #2a2a3a', borderRadius: 24, padding: 48, width: '100%', maxWidth: 420 }}>
        <div style={{ textAlign: 'center', marginBottom: 40 }}>
          <div style={{ fontSize: 56, background: 'linear-gradient(135deg, #6366f1, #a855f7)', WebkitBackgroundClip: 'text', WebkitTextFillColor: 'transparent' }}>✦</div>
          <h1 style={{ fontSize: 26, fontWeight: 600, margin: '16px 0 8px', color: '#fff' }}>VTuber Content Studio</h1>
          <p style={{ color: '#999', fontSize: 15 }}>虛擬網紅內容管理系統</p>
        </div>

        <div style={{ display: 'flex', flexDirection: 'column', gap: 20 }}>
          <div>
            <label style={{ display: 'block', fontSize: 14, fontWeight: 500, color: '#999', marginBottom: 8 }}>帳號</label>
            <input
              type="text"
              style={inputStyle}
              value={username}
              onChange={(e) => setUsername(e.target.value)}
              onKeyDown={(e) => e.key === 'Enter' && handleLogin()}
              placeholder="請輸入帳號"
            />
          </div>
          <div>
            <label style={{ display: 'block', fontSize: 14, fontWeight: 500, color: '#999', marginBottom: 8 }}>密碼</label>
            <input
              type="password"
              style={inputStyle}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              onKeyDown={(e) => e.key === 'Enter' && handleLogin()}
              placeholder="請輸入密碼"
            />
          </div>
          {error && <div style={{ background: 'rgba(239,68,68,0.1)', border: '1px solid #ef4444', borderRadius: 10, padding: '12px 16px', color: '#ef4444', fontSize: 14, textAlign: 'center' }}>{error}</div>}
          <button style={{ ...btnStyle, opacity: loading ? 0.7 : 1 }} onClick={handleLogin} disabled={loading}>{loading ? '登入中...' : '登入系統'}</button>
        </div>

      </div>
    </div>
  );
}

function Dashboard({ user, onLogout }) {
  const [view, setView] = useState('dashboard');
  const [influencers, setInfluencers] = useState([]);
  const [selectedInf, setSelectedInf] = useState(null);
  const [topics, setTopics] = useState([]);
  const [selectedTopic, setSelectedTopic] = useState(null);
  const [posts, setPosts] = useState(null);
  const [imagePrompt, setImagePrompt] = useState(null);
  const [loading, setLoading] = useState(false);
  const [loadingMsg, setLoadingMsg] = useState('');
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');
  const [editingInf, setEditingInf] = useState(null);
  const [googleScriptUrl] = useState(CONFIG.GOOGLE_SCRIPT_URL);
  const [isOnline] = useState(true); // 永遠是線上模式

  // Form states - 基本資料
  const [infName, setInfName] = useState('');
  const [infPersona, setInfPersona] = useState('');
  const [infTraits, setInfTraits] = useState('');
  const [infAudience, setInfAudience] = useState('');
  const [infTone, setInfTone] = useState('');
  const [infAppearance, setInfAppearance] = useState('');
  const [infLang, setInfLang] = useState('zh-TW');

  // Form states - 進階設定（新增）
  const [infWritingStyle, setInfWritingStyle] = useState(''); // 文案風格規範
  const [infContentThemes, setInfContentThemes] = useState(''); // 內容主題軸線
  const [infProducts, setInfProducts] = useState(''); // 適合帶貨產品
  const [infForbidden, setInfForbidden] = useState(''); // 禁止事項

  // 編輯模式
  const [editingPost, setEditingPost] = useState(null); // 'facebook', 'instagram', 'threads', 'twitter', 'image'

  // 中英對照顯示
  const [showTranslation, setShowTranslation] = useState(true); // 預設顯示翻譯

  // 圖片指令詳細 Tab
  const [imageDetailTab, setImageDetailTab] = useState('prompt'); // 'prompt', 'outfit', 'pose', 'scene'

  // 主題庫
  const [savedTopics, setSavedTopics] = useState([]);
  const [showTopicLibrary, setShowTopicLibrary] = useState(false);
  const [selectedSavedTopics, setSelectedSavedTopics] = useState([]); // 多選儲存

  // 載入網紅資料
  useEffect(() => {
    const loadData = async () => {
      const data = await StorageService.getInfluencers(user.id);
      setInfluencers(data);
    };
    loadData();
  }, [user.id]);

  useEffect(() => { if (success) { const t = setTimeout(() => setSuccess(''), 3000); return () => clearTimeout(t); } }, [success]);
  useEffect(() => { if (error) { const t = setTimeout(() => setError(''), 5000); return () => clearTimeout(t); } }, [error]);

  const resetContent = () => { setSelectedInf(null); setTopics([]); setSelectedTopic(null); setPosts(null); setImagePrompt(null); setEditingPost(null); setShowTopicLibrary(false); setSelectedSavedTopics([]); setShowTranslation(true); setImageDetailTab('prompt'); };
  const resetForm = () => {
    setInfName(''); setInfPersona(''); setInfTraits(''); setInfAudience(''); setInfTone(''); setInfAppearance(''); setInfLang('zh-TW');
    setInfWritingStyle(''); setInfContentThemes(''); setInfProducts(''); setInfForbidden('');
    setEditingInf(null);
  };

  // 載入主題庫
  const loadSavedTopics = async (influencerId) => {
    const result = await CloudService.getSavedTopics(user.id, influencerId);
    if (result.success && result.topics) {
      setSavedTopics(result.topics);
    }
  };

  // 儲存選中的主題到主題庫
  const saveSelectedTopics = async () => {
    if (selectedSavedTopics.length === 0) {
      setError('請先勾選要儲存的主題');
      return;
    }
    setLoading(true);
    setLoadingMsg('儲存主題到主題庫...');

    const topicsToSave = topics.filter((_, idx) => selectedSavedTopics.includes(idx));
    const result = await CloudService.saveTopics({
      userId: user.id,
      influencerId: selectedInf.id,
      influencerName: selectedInf.name,
      topics: topicsToSave
    });

    setLoading(false);
    setLoadingMsg('');

    if (result.success) {
      setSuccess(`已儲存 ${topicsToSave.length} 個主題到主題庫！`);
      setSelectedSavedTopics([]);
      loadSavedTopics(selectedInf.id);
    } else {
      setError(result.error || '儲存失敗');
    }
  };

  // 從主題庫刪除主題
  const deleteSavedTopic = async (topicId) => {
    if (!window.confirm('確定刪除這個主題？')) return;
    const result = await CloudService.deleteTopic(topicId);
    if (result.success) {
      setSavedTopics(savedTopics.filter(t => t.id !== topicId));
      setSuccess('已刪除');
    } else {
      setError(result.error || '刪除失敗');
    }
  };

  // 切換主題選取
  const toggleTopicSelection = (idx) => {
    setSelectedSavedTopics(prev =>
      prev.includes(idx) ? prev.filter(i => i !== idx) : [...prev, idx]
    );
  };

  // 更新貼文內容
  const updatePostContent = (platform, field, value) => {
    setPosts(prev => ({
      ...prev,
      posts: {
        ...prev.posts,
        [platform]: {
          ...prev.posts[platform],
          [field]: value
        }
      }
    }));
  };

  // 更新圖片指令
  const updateImagePrompt = (field, value) => {
    setImagePrompt(prev => ({
      ...prev,
      [field]: value
    }));
  };

  const loadForm = (i) => {
    setInfName(i.name || '');
    setInfPersona(i.persona || '');
    setInfTraits(i.traits || '');
    setInfAudience(i.targetAudience || '');
    setInfTone(i.tone || '');
    setInfAppearance(i.appearance || '');
    setInfLang(i.language || 'zh-TW');
    // 新增欄位
    setInfWritingStyle(i.writingStyle || '');
    setInfContentThemes(i.contentThemes || '');
    setInfProducts(i.products || '');
    setInfForbidden(i.forbidden || '');
    setEditingInf(i);
  };

  const handleSaveInf = async () => {
    if (!infName || !infPersona || !infTraits) { setError('請填寫必填欄位'); return; }
    const data = {
      name: infName,
      persona: infPersona,
      traits: infTraits,
      targetAudience: infAudience,
      tone: infTone,
      appearance: infAppearance,
      language: infLang,
      // 新增欄位
      writingStyle: infWritingStyle,
      contentThemes: infContentThemes,
      products: infProducts,
      forbidden: infForbidden
    };
    setLoading(true);
    setLoadingMsg('儲存中...');
    if (editingInf) {
      await StorageService.updateInfluencer({ ...data, id: editingInf.id, userId: user.id });
      setInfluencers(influencers.map(i => i.id === editingInf.id ? { ...data, id: editingInf.id, userId: user.id } : i));
      setSuccess('更新成功！' + (isOnline ? ' (已同步雲端)' : ' (本地儲存)'));
    } else {
      const n = await StorageService.saveInfluencer({ ...data, userId: user.id });
      setInfluencers([...influencers, n]);
      setSuccess('建立成功！' + (isOnline ? ' (已同步雲端)' : ' (本地儲存)'));
    }
    setLoading(false);
    setLoadingMsg('');
    resetForm();
    setView('influencers');
  };

  const handleDeleteInf = async (id) => {
    if (!window.confirm('確定刪除？')) return;
    await StorageService.deleteInfluencer(id);
    setInfluencers(influencers.filter(i => i.id !== id));
    setSuccess('已刪除');
  };

  const handleGenerateTopics = async () => {
    const l = LANGUAGE_OPTIONS.find(x => x.code === selectedInf.language);
    setLoading(true); setLoadingMsg('使用 ' + (l?.name || '') + ' 產生主題...');
    try {
      const r = await GPTService.generateWeeklyTopics(selectedInf);
      if (r.topics?.length) { setTopics(r.topics); setSuccess('產生 ' + r.topics.length + ' 個主題！'); }
      else setError('產生失敗');
    } catch (e) { setError(e.message); }
    setLoading(false); setLoadingMsg('');
  };

  const handleGeneratePosts = async () => {
    const l = LANGUAGE_OPTIONS.find(x => x.code === selectedInf.language);
    setLoading(true); setLoadingMsg('使用 ' + (l?.name || '') + ' 產生貼文...');
    try {
      const r = await GPTService.generatePlatformPosts(selectedInf, selectedTopic);
      if (r.posts) { setPosts(r); setSuccess('產生成功！'); }
      else setError('產生失敗');
    } catch (e) { setError(e.message); }
    setLoading(false); setLoadingMsg('');
  };

  const handleGenerateImage = async () => {
    setLoading(true); setLoadingMsg('產生圖片指令...');
    try {
      const r = await GPTService.generateImagePrompt(selectedInf, selectedTopic, posts.posts);
      if (r.prompt_en) { setImagePrompt(r); setSuccess('產生成功！'); }
      else setError('產生失敗');
    } catch (e) { setError(e.message); }
    setLoading(false); setLoadingMsg('');
  };

  const copyPost = (p) => {
    const x = posts.posts[p];
    const t = p === 'threads' ? '#' + x.hashtag + '\n\n' + x.content : x.content + '\n\n' + (x.hashtags || []).map(h => '#' + h).join(' ');
    navigator.clipboard.writeText(t);
    setSuccess('已複製！');
  };

  const saveToGoogleSheets = async () => {
    if (!googleScriptUrl) {
      setError('請先在設定頁面填入 Google Apps Script URL');
      return;
    }
    setLoading(true);
    setLoadingMsg('儲存到 Google Sheets...');

    const postData = {
      userId: user.id,
      influencerId: selectedInf.id,
      influencer: selectedInf.name,
      topic: selectedTopic.title,
      facebook: posts.posts.facebook.content + '\n\n' + posts.posts.facebook.hashtags.map(h => '#' + h).join(' '),
      instagram: posts.posts.instagram.content + '\n\n' + posts.posts.instagram.hashtags.map(h => '#' + h).join(' '),
      threads: '#' + posts.posts.threads.hashtag + '\n\n' + posts.posts.threads.content,
      twitter: posts.posts.twitter.content + '\n\n' + posts.posts.twitter.hashtags.map(h => '#' + h).join(' '),
      imagePrompt: imagePrompt?.prompt_en || ''
    };

    const result = await StorageService.savePosts(postData);
    setLoading(false);
    setLoadingMsg('');

    if (result.success) {
      setSuccess('已儲存到 Google Sheets！');
    } else if (result.offline) {
      setError('離線模式：無法儲存到雲端');
    } else {
      setError(result.error || '儲存失敗');
    }
  };

  const lang = selectedInf ? LANGUAGE_OPTIONS.find(l => l.code === selectedInf.language) : null;
  const step = !selectedInf ? 1 : topics.length === 0 ? 2 : !selectedTopic ? 2 : !posts ? 3 : !imagePrompt ? 4 : 5;

  const S = {
    container: { display: 'flex', minHeight: '100vh', background: '#0a0a0f' },
    sidebar: { width: 260, background: '#13131a', borderRight: '1px solid #2a2a3a', display: 'flex', flexDirection: 'column', position: 'fixed', height: '100vh' },
    sidebarHeader: { padding: 24, display: 'flex', alignItems: 'center', gap: 12, borderBottom: '1px solid #2a2a3a' },
    sidebarLogo: { fontSize: 32, background: 'linear-gradient(135deg, #6366f1, #a855f7)', WebkitBackgroundClip: 'text', WebkitTextFillColor: 'transparent' },
    sidebarTitle: { fontWeight: 600, fontSize: 18 },
    navMenu: { padding: 16, display: 'flex', flexDirection: 'column', gap: 4, flex: 1 },
    navBtn: { background: 'transparent', border: 'none', borderRadius: 10, padding: '14px 16px', display: 'flex', alignItems: 'center', gap: 12, fontSize: 15, color: '#999', cursor: 'pointer', textAlign: 'left' },
    navBtnActive: { background: 'linear-gradient(135deg, #6366f1, #a855f7)', color: '#fff' },
    sidebarFooter: { padding: 16, borderTop: '1px solid #2a2a3a' },
    userInfo: { display: 'flex', alignItems: 'center', gap: 10, padding: 12, background: '#1a1a24', borderRadius: 10, marginBottom: 8 },
    logoutBtn: { width: '100%', background: 'transparent', border: '1px solid #2a2a3a', borderRadius: 10, padding: 12, color: '#999', cursor: 'pointer', fontSize: 14 },
    main: { marginLeft: 260, flex: 1, padding: '32px 40px' },
    toast: { position: 'fixed', top: 24, right: 24, padding: '16px 24px', borderRadius: 12, fontSize: 14, zIndex: 1000 },
    successToast: { background: 'rgba(34,197,94,0.1)', border: '1px solid #22c55e', color: '#22c55e' },
    errorToast: { background: 'rgba(239,68,68,0.1)', border: '1px solid #ef4444', color: '#ef4444' },
    pageTitle: { fontSize: 28, fontWeight: 600, marginBottom: 8 },
    pageSubtitle: { color: '#999', fontSize: 15, marginBottom: 32 },
    card: { background: '#13131a', border: '1px solid #2a2a3a', borderRadius: 16, padding: 24 },
    grid: { display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(300px, 1fr))', gap: 20 },
    input: { background: '#1a1a24', border: '1px solid #2a2a3a', borderRadius: 12, padding: '14px 16px', fontSize: 15, color: '#fff', width: '100%', outline: 'none' },
    textarea: { background: '#1a1a24', border: '1px solid #2a2a3a', borderRadius: 12, padding: '14px 16px', fontSize: 15, color: '#fff', width: '100%', outline: 'none', resize: 'vertical', minHeight: 100, fontFamily: 'inherit' },
    select: { background: '#1a1a24', border: '1px solid #2a2a3a', borderRadius: 12, padding: '14px 16px', fontSize: 15, color: '#fff', width: '100%', outline: 'none' },
    primaryBtn: { background: 'linear-gradient(135deg, #6366f1, #a855f7)', border: 'none', borderRadius: 12, padding: '16px 28px', fontSize: 16, fontWeight: 600, color: '#fff', cursor: 'pointer' },
    secondaryBtn: { background: 'transparent', border: '1px solid #2a2a3a', borderRadius: 12, padding: '14px 28px', fontSize: 15, color: '#999', cursor: 'pointer' },
    greenBtn: { background: 'linear-gradient(135deg, #22c55e, #16a34a)', border: 'none', borderRadius: 12, padding: '16px 28px', fontSize: 16, fontWeight: 600, color: '#fff', cursor: 'pointer' },
    avatar: { width: 56, height: 56, background: 'linear-gradient(135deg, #6366f1, #a855f7)', borderRadius: 14, display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 24, fontWeight: 600 },
    tag: { background: '#1a1a24', border: '1px solid #2a2a3a', borderRadius: 6, padding: '4px 10px', fontSize: 12, color: '#999', display: 'inline-block', marginRight: 8 },
    langTag: { background: 'rgba(99,102,241,0.1)', borderColor: '#6366f1', color: '#818cf8' },
    spinner: { width: 56, height: 56, border: '3px solid #2a2a3a', borderTopColor: '#6366f1', borderRadius: '50%', animation: 'spin 1s linear infinite', margin: '0 auto 24px' },
  };

  const isAdmin = user.role === 'admin';

  // 不需要設定頁面，URL 已內建
  const navItems = [
    { v: 'dashboard', icon: '◈', label: '總覽' },
    { v: 'influencers', icon: '◉', label: '網紅管理' },
    { v: 'create', icon: '✧', label: '新增網紅' },
    { v: 'content', icon: '◇', label: '內容產生' },
    { v: 'guide', icon: '?', label: '使用說明' },
  ];

  return (
    <div style={S.container}>
      {/* Sidebar */}
      <nav style={S.sidebar}>
        <div style={S.sidebarHeader}>
          <span style={S.sidebarLogo}>✦</span>
          <span style={S.sidebarTitle}>VTuber Studio</span>
        </div>
        <div style={S.navMenu}>
          {navItems.map(item => (
            <button
              key={item.v}
              style={{ ...S.navBtn, ...(view === item.v ? S.navBtnActive : {}) }}
              onClick={() => { setView(item.v); if (item.v !== 'content') resetContent(); if (item.v === 'create') resetForm(); }}
            >
              <span style={{ fontSize: 18, width: 24, textAlign: 'center' }}>{item.icon}</span>
              <span>{item.label}</span>
            </button>
          ))}
        </div>
        <div style={S.sidebarFooter}>
          <div style={S.userInfo}>
            <span>{isAdmin ? '👑' : '👤'}</span>
            <span>{user.name}</span>
            <span style={{ fontSize: 11, color: '#666', marginLeft: 4 }}>{isAdmin ? '管理員' : '員工'}</span>
          </div>
          <button style={S.logoutBtn} onClick={onLogout}>登出</button>
        </div>
      </nav>

      {/* Main */}
      <main style={S.main}>
        {success && <div style={{ ...S.toast, ...S.successToast }}>{success}</div>}
        {error && <div style={{ ...S.toast, ...S.errorToast }}>{error}</div>}

        {/* Dashboard */}
        {view === 'dashboard' && (
          <div>
            <h1 style={S.pageTitle}>歡迎回來，{user.name} 👋</h1>
            <p style={S.pageSubtitle}>開始創作精彩內容！</p>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 20, marginBottom: 40 }}>
              <div style={S.card}><div style={{ fontSize: 36 }}>◉</div><div style={{ fontSize: 32, fontWeight: 700, background: 'linear-gradient(135deg, #6366f1, #a855f7)', WebkitBackgroundClip: 'text', WebkitTextFillColor: 'transparent' }}>{influencers.length}</div><div style={{ color: '#999' }}>網紅人設</div></div>
              <div style={S.card}><div style={{ fontSize: 36 }}>🌍</div><div style={{ fontSize: 32, fontWeight: 700, background: 'linear-gradient(135deg, #6366f1, #a855f7)', WebkitBackgroundClip: 'text', WebkitTextFillColor: 'transparent' }}>{LANGUAGE_OPTIONS.length}</div><div style={{ color: '#999' }}>支援語言</div></div>
              <div style={S.card}><div style={{ fontSize: 36 }}>📱</div><div style={{ fontSize: 32, fontWeight: 700, background: 'linear-gradient(135deg, #6366f1, #a855f7)', WebkitBackgroundClip: 'text', WebkitTextFillColor: 'transparent' }}>4</div><div style={{ color: '#999' }}>支援平台</div></div>
            </div>
            <h2 style={{ fontSize: 20, marginBottom: 20 }}>🌐 支援語言</h2>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(150px, 1fr))', gap: 12, marginBottom: 40 }}>
              {LANGUAGE_OPTIONS.map(l => <div key={l.code} style={{ ...S.card, textAlign: 'center', padding: 16 }}><div style={{ fontSize: 28 }}>{l.flag}</div><div style={{ fontWeight: 600 }}>{l.name}</div><div style={{ fontSize: 11, color: '#666' }}>{l.desc}</div></div>)}
            </div>
            <h2 style={{ fontSize: 20, marginBottom: 20 }}>快速操作</h2>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, 1fr)', gap: 20 }}>
              <button style={{ ...S.card, textAlign: 'left', cursor: 'pointer' }} onClick={() => { setView('create'); resetForm(); }}>
                <div style={{ fontSize: 48, background: 'linear-gradient(135deg, #6366f1, #a855f7)', WebkitBackgroundClip: 'text', WebkitTextFillColor: 'transparent' }}>+</div>
                <div style={{ fontSize: 18, fontWeight: 600, marginTop: 16 }}>新增網紅</div>
                <div style={{ color: '#999', fontSize: 14 }}>建立虛擬網紅人設</div>
              </button>
              <button style={{ ...S.card, textAlign: 'left', cursor: 'pointer' }} onClick={() => setView('content')}>
                <div style={{ fontSize: 48, background: 'linear-gradient(135deg, #6366f1, #a855f7)', WebkitBackgroundClip: 'text', WebkitTextFillColor: 'transparent' }}>✦</div>
                <div style={{ fontSize: 18, fontWeight: 600, marginTop: 16 }}>產生內容</div>
                <div style={{ color: '#999', fontSize: 14 }}>產生社群貼文</div>
              </button>
            </div>
          </div>
        )}

        {/* Influencers List */}
        {view === 'influencers' && (
          <div>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 32 }}>
              <div><h1 style={S.pageTitle}>網紅管理</h1><p style={{ color: '#999' }}>管理虛擬網紅人設</p></div>
              <button style={S.primaryBtn} onClick={() => { setView('create'); resetForm(); }}>+ 新增網紅</button>
            </div>
            {influencers.length === 0 ? (
              <div style={{ ...S.card, textAlign: 'center', padding: 80 }}>
                <div style={{ fontSize: 72, background: 'linear-gradient(135deg, #6366f1, #a855f7)', WebkitBackgroundClip: 'text', WebkitTextFillColor: 'transparent', marginBottom: 24 }}>◉</div>
                <h3>尚未建立任何網紅</h3>
                <p style={{ color: '#999' }}>點擊上方按鈕開始建立</p>
              </div>
            ) : (
              <div style={S.grid}>
                {influencers.map(inf => {
                  const il = LANGUAGE_OPTIONS.find(l => l.code === inf.language) || LANGUAGE_OPTIONS[0];
                  return (
                    <div key={inf.id} style={S.card}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 16, marginBottom: 16 }}>
                        <div style={S.avatar}>{inf.name?.[0]}</div>
                        <div>
                          <h3 style={{ fontSize: 18, marginBottom: 8 }}>{inf.name}</h3>
                          <div>{inf.tone && <span style={S.tag}>{inf.tone}</span>}<span style={{ ...S.tag, ...S.langTag }}>{il.flag} {il.name}</span></div>
                        </div>
                      </div>
                      <p style={{ color: '#999', fontSize: 14, marginBottom: 16 }}>{inf.persona?.substring(0, 80)}...</p>
                      <div style={{ marginBottom: 20 }}>{inf.traits?.split(',').slice(0, 3).map((t, i) => <span key={i} style={{ ...S.tag, ...S.langTag }}>{t.trim()}</span>)}</div>
                      <div style={{ display: 'flex', gap: 8 }}>
                        <button style={{ flex: 1, padding: 10, borderRadius: 8, background: 'linear-gradient(135deg, #6366f1, #a855f7)', border: 'none', color: '#fff', cursor: 'pointer' }} onClick={() => { setSelectedInf(inf); setView('content'); }}>產生內容</button>
                        <button style={{ flex: 1, padding: 10, borderRadius: 8, background: 'transparent', border: '1px solid #2a2a3a', color: '#999', cursor: 'pointer' }} onClick={() => { loadForm(inf); setView('create'); }}>編輯</button>
                        <button style={{ padding: 10, borderRadius: 8, background: 'transparent', border: '1px solid #ef4444', color: '#ef4444', cursor: 'pointer' }} onClick={() => handleDeleteInf(inf.id)}>刪除</button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        )}

        {/* Create/Edit Influencer */}
        {view === 'create' && (
          <div>
            <h1 style={S.pageTitle}>{editingInf ? '編輯網紅' : '建立虛擬網紅'}</h1>
            <p style={S.pageSubtitle}>{editingInf ? '修改網紅資料' : '填寫資料定義網紅人設'}</p>

            <div style={{ ...S.card, marginBottom: 24 }}>
              <h2 style={{ fontSize: 18, marginBottom: 24, paddingBottom: 16, borderBottom: '1px solid #2a2a3a' }}>📝 基本資料</h2>
              <div style={{ marginBottom: 20 }}>
                <label style={{ display: 'block', fontSize: 14, color: '#999', marginBottom: 8 }}>網紅名稱 *</label>
                <input type="text" style={S.input} value={infName} onChange={(e) => setInfName(e.target.value)} placeholder="例如：小櫻 Sakura" />
              </div>
              <div style={{ marginBottom: 20 }}>
                <label style={{ display: 'block', fontSize: 14, color: '#999', marginBottom: 8 }}>內容語言 *</label>
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 10 }}>
                  {LANGUAGE_OPTIONS.map(l => (
                    <button
                      key={l.code}
                      type="button"
                      style={{ background: infLang === l.code ? 'rgba(99,102,241,0.1)' : '#1a1a24', border: infLang === l.code ? '2px solid #6366f1' : '2px solid #2a2a3a', borderRadius: 12, padding: '14px 12px', cursor: 'pointer', display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 6, color: '#fff' }}
                      onClick={() => setInfLang(l.code)}
                    >
                      <span style={{ fontSize: 24 }}>{l.flag}</span>
                      <span style={{ fontSize: 13 }}>{l.name}</span>
                    </button>
                  ))}
                </div>
              </div>
              <div style={{ marginBottom: 20 }}>
                <label style={{ display: 'block', fontSize: 14, color: '#999', marginBottom: 8 }}>人設背景 *</label>
                <textarea style={S.textarea} value={infPersona} onChange={(e) => setInfPersona(e.target.value)} placeholder="描述網紅的身份、背景故事..." rows={4} />
              </div>
              <div style={{ marginBottom: 20 }}>
                <label style={{ display: 'block', fontSize: 14, color: '#999', marginBottom: 8 }}>性格特性 *</label>
                <textarea style={S.textarea} value={infTraits} onChange={(e) => setInfTraits(e.target.value)} placeholder="用逗號分隔：活潑, 愛吃甜食..." rows={3} />
              </div>
            </div>

            <div style={{ ...S.card, marginBottom: 24 }}>
              <h2 style={{ fontSize: 18, marginBottom: 24, paddingBottom: 16, borderBottom: '1px solid #2a2a3a' }}>🎯 目標設定</h2>
              <div style={{ marginBottom: 20 }}>
                <label style={{ display: 'block', fontSize: 14, color: '#999', marginBottom: 8 }}>目標受眾</label>
                <input type="text" style={S.input} value={infAudience} onChange={(e) => setInfAudience(e.target.value)} placeholder="例如：25-40歲注重生活品質的都會女性" />
              </div>
              <div style={{ marginBottom: 20 }}>
                <label style={{ display: 'block', fontSize: 14, color: '#999', marginBottom: 8 }}>風格調性</label>
                <select style={S.select} value={infTone} onChange={(e) => setInfTone(e.target.value)}>
                  <option value="">請選擇...</option>
                  <option value="可愛甜美">🌸 可愛甜美</option>
                  <option value="酷帥個性">😎 酷帥個性</option>
                  <option value="知性優雅">📚 知性優雅</option>
                  <option value="搞笑幽默">😂 搞笑幽默</option>
                  <option value="療癒溫暖">🌿 療癒溫暖</option>
                  <option value="熱血元氣">🔥 熱血元氣</option>
                  <option value="沉穩質感">✨ 沉穩質感</option>
                  <option value="簡約自然">🍃 簡約自然</option>
                </select>
              </div>
              <div>
                <label style={{ display: 'block', fontSize: 14, color: '#999', marginBottom: 8 }}>外觀描述（圖片生成用）</label>
                <textarea style={S.textarea} value={infAppearance} onChange={(e) => setInfAppearance(e.target.value)} placeholder="穿著簡單、線條乾淨、妝感自然、站姿放鬆..." rows={3} />
              </div>
            </div>

            <div style={{ ...S.card, marginBottom: 24 }}>
              <h2 style={{ fontSize: 18, marginBottom: 24, paddingBottom: 16, borderBottom: '1px solid #2a2a3a' }}>✍️ 文案風格規範</h2>
              <div style={{ marginBottom: 20 }}>
                <label style={{ display: 'block', fontSize: 14, color: '#999', marginBottom: 8 }}>說話/寫作風格</label>
                <textarea
                  style={S.textarea}
                  value={infWritingStyle}
                  onChange={(e) => setInfWritingStyle(e.target.value)}
                  placeholder="例如：&#10;• 不用感嘆號&#10;• 少用 emoji&#10;• 不說教，只分享感受&#10;• 多留白&#10;• 語氣溫和、成熟、克制&#10;• 句子有重量，不急著回應"
                  rows={5}
                />
                <p style={{ fontSize: 12, color: '#666', marginTop: 8 }}>描述文案的語氣、禁用符號、句型特色等</p>
              </div>
              <div>
                <label style={{ display: 'block', fontSize: 14, color: '#999', marginBottom: 8 }}>內容主題軸線</label>
                <textarea
                  style={S.textarea}
                  value={infContentThemes}
                  onChange={(e) => setInfContentThemes(e.target.value)}
                  placeholder="例如：&#10;1. 早晨儀式感 - 咖啡、窗光、慢慢開始的一天&#10;2. 自我整理 - 工作桌、筆記、想法梳理&#10;3. 身體照顧 - 伸展、散步、運動後的放鬆&#10;4. 情緒覺察 - 不說大道理，只分享感受&#10;5. 生活選擇 - 為什麼今天這樣過，而不是那樣"
                  rows={6}
                />
                <p style={{ fontSize: 12, color: '#666', marginTop: 8 }}>固定的內容主題，讓 AI 產生主題時參考</p>
              </div>
            </div>

            <div style={{ ...S.card, marginBottom: 24 }}>
              <h2 style={{ fontSize: 18, marginBottom: 24, paddingBottom: 16, borderBottom: '1px solid #2a2a3a' }}>🛍️ 商業設定</h2>
              <div style={{ marginBottom: 20 }}>
                <label style={{ display: 'block', fontSize: 14, color: '#999', marginBottom: 8 }}>適合帶貨的產品類型</label>
                <textarea
                  style={S.textarea}
                  value={infProducts}
                  onChange={(e) => setInfProducts(e.target.value)}
                  placeholder="例如：&#10;• 居家與生活必需品&#10;• 健康保養／營養補充品&#10;• 手帳／規劃本&#10;• 健身／瑜伽用品&#10;• 簡單成分的保養品"
                  rows={4}
                />
              </div>
              <div>
                <label style={{ display: 'block', fontSize: 14, color: '#999', marginBottom: 8 }}>禁止/不適合的內容</label>
                <textarea
                  style={S.textarea}
                  value={infForbidden}
                  onChange={(e) => setInfForbidden(e.target.value)}
                  placeholder="例如：&#10;• 夜店感&#10;• 強烈性感&#10;• 高張力情緒型內容&#10;• 過度商業推銷&#10;• 炫富內容"
                  rows={4}
                />
                <p style={{ fontSize: 12, color: '#666', marginTop: 8 }}>AI 會避免產生這些類型的內容</p>
              </div>
            </div>

            <div style={{ display: 'flex', gap: 16, justifyContent: 'flex-end' }}>
              <button style={S.secondaryBtn} onClick={() => { resetForm(); setView('influencers'); }}>取消</button>
              <button style={S.primaryBtn} onClick={handleSaveInf}>{editingInf ? '更新網紅' : '建立網紅'}</button>
            </div>
          </div>
        )}

        {/* Content Generator */}
        {view === 'content' && (
          <div>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 32 }}>
              <div><h1 style={S.pageTitle}>內容產生器</h1><p style={{ color: '#999' }}>使用 AI 產生社群內容</p></div>
              {selectedInf && <button style={S.secondaryBtn} onClick={resetContent}>重新開始</button>}
            </div>

            {/* Step Indicator */}
            <div style={{ ...S.card, display: 'flex', alignItems: 'center', justifyContent: 'center', marginBottom: 32, padding: 28 }}>
              {['選擇網紅', '選擇主題', '產生貼文', '圖片指令'].map((label, i) => (
                <React.Fragment key={i}>
                  {i > 0 && <div style={{ width: 60, height: 2, background: '#2a2a3a', margin: '0 12px' }}></div>}
                  <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 10, opacity: step > i ? 1 : 0.4 }}>
                    <div style={{ width: 44, height: 44, borderRadius: '50%', display: 'flex', alignItems: 'center', justifyContent: 'center', fontWeight: 600, background: step > i ? 'linear-gradient(135deg, #6366f1, #a855f7)' : '#2a2a3a' }}>{step > i + 1 ? '✓' : i + 1}</div>
                    <span style={{ fontSize: 13, color: '#999' }}>{label}</span>
                  </div>
                </React.Fragment>
              ))}
            </div>

            {/* Loading */}
            {loading && (
              <div style={{ ...S.card, textAlign: 'center', padding: 80 }}>
                <div style={S.spinner}></div>
                <p>{loadingMsg}</p>
              </div>
            )}

            {/* Step 1: Select Influencer */}
            {!selectedInf && !loading && (
              <div style={S.card}>
                <h2 style={{ marginBottom: 24 }}>步驟一：選擇網紅</h2>
                {influencers.length === 0 ? (
                  <div style={{ textAlign: 'center', padding: 40 }}>
                    <p>請先建立網紅人設</p>
                    <button style={{ ...S.primaryBtn, marginTop: 16 }} onClick={() => setView('create')}>建立網紅</button>
                  </div>
                ) : (
                  <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(220px, 1fr))', gap: 16 }}>
                    {influencers.map(inf => {
                      const il = LANGUAGE_OPTIONS.find(x => x.code === inf.language) || LANGUAGE_OPTIONS[0];
                      return (
                        <button key={inf.id} style={{ background: '#1a1a24', border: '1px solid #2a2a3a', borderRadius: 14, padding: 24, textAlign: 'center', cursor: 'pointer', color: '#fff' }} onClick={() => setSelectedInf(inf)}>
                          <div style={{ ...S.avatar, width: 60, height: 60, fontSize: 28, margin: '0 auto' }}>{inf.name?.[0]}</div>
                          <h3 style={{ margin: '12px 0 8px' }}>{inf.name}</h3>
                          <p style={{ color: '#999', fontSize: 13 }}>{inf.persona?.substring(0, 50)}...</p>
                          <div style={{ marginTop: 12 }}>{inf.tone && <span style={S.tag}>{inf.tone}</span>}<span style={{ ...S.tag, ...S.langTag }}>{il.flag} {il.name}</span></div>
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>
            )}

            {/* Step 2: Select/Generate Topic */}
            {selectedInf && !selectedTopic && !loading && (
              <div style={S.card}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 24 }}>
                  <h2>步驟二：選擇主題</h2>
                  <button
                    style={{ ...S.secondaryBtn, padding: '10px 20px', fontSize: 14 }}
                    onClick={() => { setShowTopicLibrary(!showTopicLibrary); if (!showTopicLibrary) loadSavedTopics(selectedInf.id); }}
                  >
                    📚 {showTopicLibrary ? '返回產生主題' : '主題庫'}
                  </button>
                </div>
                <div style={{ display: 'flex', alignItems: 'center', gap: 16, background: '#1a1a24', borderRadius: 12, padding: '16px 20px', marginBottom: 24 }}>
                  <div style={S.avatar}>{selectedInf.name?.[0]}</div>
                  <div><strong>{selectedInf.name}</strong><br /><span style={{ color: '#999', fontSize: 13 }}>{selectedInf.tone} · {lang?.flag} {lang?.name}</span></div>
                </div>

                {/* 主題庫視圖 */}
                {showTopicLibrary ? (
                  <div>
                    <p style={{ color: '#999', marginBottom: 16 }}>從主題庫選擇：</p>
                    {savedTopics.length === 0 ? (
                      <div style={{ textAlign: 'center', padding: 40, background: '#1a1a24', borderRadius: 12 }}>
                        <p style={{ color: '#666' }}>主題庫是空的</p>
                        <p style={{ color: '#666', fontSize: 13, marginTop: 8 }}>產生主題後可以儲存到這裡</p>
                      </div>
                    ) : (
                      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(280px, 1fr))', gap: 16 }}>
                        {savedTopics.map((t) => (
                          <div key={t.id} style={{ background: '#1a1a24', border: '1px solid #2a2a3a', borderRadius: 14, padding: 20, position: 'relative' }}>
                            <button
                              style={{ position: 'absolute', top: 12, right: 12, background: 'transparent', border: 'none', color: '#ef4444', cursor: 'pointer', fontSize: 16 }}
                              onClick={() => deleteSavedTopic(t.id)}
                            >×</button>
                            <div style={{ fontSize: 12, fontWeight: 600, color: '#818cf8', marginBottom: 8 }}>{t.day}</div>
                            <h3 style={{ fontSize: 16, margin: '8px 0', cursor: 'pointer' }} onClick={() => setSelectedTopic(t)}>{t.title}</h3>
                            {/* 標題中文翻譯 */}
                            {t.title_zh && (
                              <p style={{ color: '#22c55e', fontSize: 13, margin: '4px 0 8px', padding: '4px 8px', background: 'rgba(34,197,94,0.1)', borderRadius: 4, display: 'inline-block' }}>
                                🇹🇼 {t.title_zh}
                              </p>
                            )}
                            <p style={{ color: '#999', fontSize: 13 }}>{t.description}</p>
                            {/* 描述中文翻譯 */}
                            {t.description_zh && (
                              <p style={{ color: '#888', fontSize: 12, marginTop: 6, fontStyle: 'italic' }}>
                                → {t.description_zh}
                              </p>
                            )}
                            <div style={{ marginTop: 12 }}><span style={S.tag}>{t.type}</span><span style={{ color: '#666', fontSize: 12 }}>{t.mood}</span></div>
                            <button
                              style={{ marginTop: 12, width: '100%', padding: 10, borderRadius: 8, background: 'linear-gradient(135deg, #6366f1, #a855f7)', border: 'none', color: '#fff', cursor: 'pointer', fontSize: 13 }}
                              onClick={() => setSelectedTopic(t)}
                            >使用這個主題</button>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                ) : (
                  // 原本的產生主題視圖
                  <>
                    {topics.length === 0 ? (
                      <div style={{ textAlign: 'center', padding: 40 }}>
                        <h3>🤖 AI 週主題產生器</h3>
                        <p style={{ color: '#999', margin: '12px 0 24px' }}>AI 將使用【{lang?.name}】產生一週主題</p>
                        <button style={{ ...S.primaryBtn, padding: '18px 48px', fontSize: 17 }} onClick={handleGenerateTopics}>✦ 產生一週主題</button>
                      </div>
                    ) : (
                      <div>
                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 16 }}>
                          <p style={{ color: '#999' }}>點擊主題直接使用，或勾選後儲存到主題庫：</p>
                          {selectedSavedTopics.length > 0 && (
                            <button style={{ ...S.greenBtn, padding: '10px 20px', fontSize: 14 }} onClick={saveSelectedTopics}>
                              💾 儲存 {selectedSavedTopics.length} 個主題
                            </button>
                          )}
                        </div>
                        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(280px, 1fr))', gap: 16, marginBottom: 24 }}>
                          {topics.map((t, i) => (
                            <div key={i} style={{ background: selectedSavedTopics.includes(i) ? 'rgba(34,197,94,0.1)' : '#1a1a24', border: selectedSavedTopics.includes(i) ? '2px solid #22c55e' : '1px solid #2a2a3a', borderRadius: 14, padding: 20, position: 'relative' }}>
                              {/* 勾選框 */}
                              <div
                                style={{ position: 'absolute', top: 12, right: 12, width: 24, height: 24, borderRadius: 6, border: selectedSavedTopics.includes(i) ? '2px solid #22c55e' : '2px solid #2a2a3a', background: selectedSavedTopics.includes(i) ? '#22c55e' : 'transparent', cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#fff', fontSize: 14 }}
                                onClick={(e) => { e.stopPropagation(); toggleTopicSelection(i); }}
                              >
                                {selectedSavedTopics.includes(i) && '✓'}
                              </div>
                              <div style={{ cursor: 'pointer' }} onClick={() => setSelectedTopic(t)}>
                                <div style={{ fontSize: 12, fontWeight: 600, color: '#818cf8', marginBottom: 8 }}>{t.day}</div>
                                <h3 style={{ fontSize: 16, margin: '8px 0' }}>{t.title}</h3>
                                {/* 標題中文翻譯 */}
                                {t.title_zh && (
                                  <p style={{ color: '#22c55e', fontSize: 13, margin: '4px 0 8px', padding: '4px 8px', background: 'rgba(34,197,94,0.1)', borderRadius: 4, display: 'inline-block' }}>
                                    🇹🇼 {t.title_zh}
                                  </p>
                                )}
                                <p style={{ color: '#999', fontSize: 13 }}>{t.description}</p>
                                {/* 描述中文翻譯 */}
                                {t.description_zh && (
                                  <p style={{ color: '#888', fontSize: 12, marginTop: 6, fontStyle: 'italic' }}>
                                    → {t.description_zh}
                                  </p>
                                )}
                                <div style={{ marginTop: 12 }}><span style={S.tag}>{t.type}</span><span style={{ color: '#666', fontSize: 12 }}>{t.mood}</span></div>
                              </div>
                            </div>
                          ))}
                        </div>
                        <div style={{ display: 'flex', gap: 16 }}>
                          <button style={{ background: 'none', border: 'none', color: '#818cf8', cursor: 'pointer' }} onClick={() => { setTopics([]); setSelectedSavedTopics([]); }}>🔄 重新產生</button>
                          <button style={{ background: 'none', border: 'none', color: '#22c55e', cursor: 'pointer' }} onClick={() => setSelectedSavedTopics(topics.map((_, i) => i))}>☑️ 全選</button>
                          <button style={{ background: 'none', border: 'none', color: '#999', cursor: 'pointer' }} onClick={() => setSelectedSavedTopics([])}>☐ 取消全選</button>
                        </div>
                      </div>
                    )}
                  </>
                )}
              </div>
            )}

            {/* Step 3: Generate Posts */}
            {selectedTopic && !posts && !loading && (
              <div style={S.card}>
                <h2 style={{ marginBottom: 24 }}>步驟三：產生貼文</h2>
                <div style={{ background: '#1a1a24', border: '1px solid #6366f1', borderRadius: 14, padding: 24, marginBottom: 32 }}>
                  <div style={{ fontSize: 12, fontWeight: 600, color: '#818cf8', marginBottom: 8 }}>{selectedTopic.day}</div>
                  <h3>{selectedTopic.title}</h3>
                  {/* 標題中文翻譯 */}
                  {selectedTopic.title_zh && (
                    <p style={{ color: '#22c55e', fontSize: 14, margin: '8px 0', padding: '6px 10px', background: 'rgba(34,197,94,0.1)', borderRadius: 6, display: 'inline-block' }}>
                      🇹🇼 {selectedTopic.title_zh}
                    </p>
                  )}
                  <p style={{ color: '#999', marginTop: 8 }}>{selectedTopic.description}</p>
                  {/* 描述中文翻譯 */}
                  {selectedTopic.description_zh && (
                    <p style={{ color: '#888', fontSize: 13, marginTop: 6, fontStyle: 'italic' }}>
                      → {selectedTopic.description_zh}
                    </p>
                  )}
                </div>
                <div style={{ textAlign: 'center', padding: 40 }}>
                  <h3>📱 四平台貼文產生器</h3>
                  <p style={{ color: '#999', margin: '12px 0' }}>使用【{lang?.name}】產生 FB、IG、Threads、X 貼文</p>
                  <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'center', gap: 12, margin: '20px 0 24px', color: '#999', fontSize: 13 }}>
                    <span>📘 FB: 標籤在後</span>
                    <span>📸 IG: 多標籤在後</span>
                    <span>🧵 Threads: 單標籤在前</span>
                    <span>𝕏: 280字+標籤在後</span>
                  </div>
                  <button style={{ ...S.primaryBtn, padding: '18px 48px', fontSize: 17 }} onClick={handleGeneratePosts}>✦ 產生四平台貼文</button>
                  <br />
                  <button style={{ background: 'none', border: 'none', color: '#818cf8', cursor: 'pointer', marginTop: 16 }} onClick={() => setSelectedTopic(null)}>← 重選主題</button>
                </div>
              </div>
            )}

            {/* Posts Result */}
            {posts && !loading && (
              <div style={S.card}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 24 }}>
                  <h2>貼文結果 {lang?.flag}</h2>
                  {/* 中英對照切換 - 只在有翻譯時顯示 */}
                  {posts.posts?.facebook?.content_zh && (
                    <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
                      <span style={{ color: '#999', fontSize: 13 }}>🇹🇼 中文對照：</span>
                      <button
                        onClick={() => setShowTranslation(!showTranslation)}
                        style={{
                          background: showTranslation ? '#22c55e' : '#2a2a3a',
                          border: 'none',
                          borderRadius: 20,
                          padding: '8px 16px',
                          color: '#fff',
                          cursor: 'pointer',
                          fontSize: 13,
                          transition: 'all 0.2s'
                        }}
                      >
                        {showTranslation ? '✓ 顯示中' : '○ 已關閉'}
                      </button>
                    </div>
                  )}
                </div>
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, 1fr)', gap: 20, marginBottom: 24 }}>
                  {[
                    { key: 'facebook', name: 'Facebook', icon: 'f', color: '#1877f2' },
                    { key: 'instagram', name: 'Instagram', icon: '📷', color: '#e1306c' },
                    { key: 'threads', name: 'Threads', icon: '@', color: '#000' },
                    { key: 'twitter', name: 'X (Twitter)', icon: '𝕏', color: '#000' },
                  ].map(p => (
                    <div key={p.key} style={{ background: '#1a1a24', borderRadius: 16, overflow: 'hidden' }}>
                      <div style={{ padding: '16px 20px', display: 'flex', alignItems: 'center', justifyContent: 'space-between', background: p.color, color: '#fff' }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
                          <span style={{ fontSize: 20, fontWeight: 700 }}>{p.icon}</span>
                          <span style={{ fontWeight: 600 }}>{p.name}</span>
                        </div>
                        <button
                          style={{ background: 'rgba(255,255,255,0.2)', border: 'none', borderRadius: 6, padding: '6px 12px', color: '#fff', cursor: 'pointer', fontSize: 12 }}
                          onClick={() => setEditingPost(editingPost === p.key ? null : p.key)}
                        >
                          {editingPost === p.key ? '✓ 完成' : '✏️ 編輯'}
                        </button>
                      </div>
                      <div style={{ padding: 20, minHeight: 200 }}>
                        {editingPost === p.key ? (
                          // 編輯模式
                          <div>
                            {p.key === 'threads' ? (
                              <>
                                <div style={{ marginBottom: 12 }}>
                                  <label style={{ fontSize: 12, color: '#999', marginBottom: 4, display: 'block' }}>Hashtag（放在前面）</label>
                                  <input
                                    type="text"
                                    style={S.input}
                                    value={posts.posts.threads?.hashtag || ''}
                                    onChange={(e) => updatePostContent('threads', 'hashtag', e.target.value)}
                                    placeholder="標籤（不含#）"
                                  />
                                </div>
                                <div>
                                  <label style={{ fontSize: 12, color: '#999', marginBottom: 4, display: 'block' }}>內容</label>
                                  <textarea
                                    style={{ ...S.textarea, minHeight: 120 }}
                                    value={posts.posts.threads?.content || ''}
                                    onChange={(e) => updatePostContent('threads', 'content', e.target.value)}
                                  />
                                </div>
                              </>
                            ) : (
                              <>
                                <div style={{ marginBottom: 12 }}>
                                  <label style={{ fontSize: 12, color: '#999', marginBottom: 4, display: 'block' }}>內容</label>
                                  <textarea
                                    style={{ ...S.textarea, minHeight: 120 }}
                                    value={posts.posts[p.key]?.content || ''}
                                    onChange={(e) => updatePostContent(p.key, 'content', e.target.value)}
                                  />
                                </div>
                                <div>
                                  <label style={{ fontSize: 12, color: '#999', marginBottom: 4, display: 'block' }}>Hashtags（用逗號分隔）</label>
                                  <input
                                    type="text"
                                    style={S.input}
                                    value={(posts.posts[p.key]?.hashtags || []).join(', ')}
                                    onChange={(e) => updatePostContent(p.key, 'hashtags', e.target.value.split(',').map(t => t.trim()).filter(t => t))}
                                    placeholder="標籤1, 標籤2, 標籤3"
                                  />
                                </div>
                              </>
                            )}
                          </div>
                        ) : (
                          // 顯示模式
                          <div>
                            {p.key === 'threads' ? (
                              <div>
                                <p><strong style={{ color: '#818cf8' }}>#{posts.posts.threads?.hashtag}</strong><br /><br />{posts.posts.threads?.content}</p>
                                {/* 中文翻譯 */}
                                {showTranslation && posts.posts.threads?.content_zh && (
                                  <div style={{
                                    marginTop: 16,
                                    padding: 14,
                                    background: 'rgba(34, 197, 94, 0.1)',
                                    borderRadius: 10,
                                    borderLeft: '3px solid #22c55e'
                                  }}>
                                    <div style={{ fontSize: 12, color: '#22c55e', marginBottom: 8, fontWeight: 600 }}>🇹🇼 中文翻譯</div>
                                    <p style={{ color: '#ccc', fontSize: 13, lineHeight: 1.7 }}>{posts.posts.threads?.content_zh}</p>
                                  </div>
                                )}
                              </div>
                            ) : (
                              <div>
                                <p style={{ whiteSpace: 'pre-wrap' }}>{posts.posts[p.key]?.content}</p>
                                <div style={{ marginTop: 16 }}>{(posts.posts[p.key]?.hashtags || []).map((t, i) => <span key={i} style={{ color: '#818cf8' }}>#{t} </span>)}</div>
                                {/* 中文翻譯 */}
                                {showTranslation && posts.posts[p.key]?.content_zh && (
                                  <div style={{
                                    marginTop: 16,
                                    padding: 14,
                                    background: 'rgba(34, 197, 94, 0.1)',
                                    borderRadius: 10,
                                    borderLeft: '3px solid #22c55e'
                                  }}>
                                    <div style={{ fontSize: 12, color: '#22c55e', marginBottom: 8, fontWeight: 600 }}>🇹🇼 中文翻譯</div>
                                    <p style={{ color: '#ccc', fontSize: 13, lineHeight: 1.7 }}>{posts.posts[p.key]?.content_zh}</p>
                                  </div>
                                )}
                              </div>
                            )}
                          </div>
                        )}
                      </div>
                      <button style={{ width: '100%', padding: 14, background: '#0a0a0f', border: 'none', color: '#999', cursor: 'pointer' }} onClick={() => copyPost(p.key)}>📋 複製貼文</button>
                    </div>
                  ))}
                </div>

                {/* Image Prompt */}
                {!imagePrompt ? (
                  <div style={{ textAlign: 'center', padding: 40, background: '#1a1a24', borderRadius: 16, marginTop: 24 }}>
                    <h3>🎨 AI 圖片指令產生器</h3>
                    <p style={{ color: '#999', margin: '12px 0 24px' }}>產生 4:5 比例的 AI 圖片 prompt（含詳細穿搭、動作、場景描述）</p>
                    <button style={{ ...S.primaryBtn, padding: '18px 48px', fontSize: 17 }} onClick={handleGenerateImage}>✦ 產生圖片指令</button>
                  </div>
                ) : (
                  <div style={{ background: '#1a1a24', borderRadius: 16, padding: 28, marginTop: 24 }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 24 }}>
                      <h2>🎨 AI 圖片指令</h2>
                      <button
                        style={{ background: editingPost === 'image' ? '#22c55e' : '#6366f1', border: 'none', borderRadius: 8, padding: '8px 16px', color: '#fff', cursor: 'pointer', fontSize: 13 }}
                        onClick={() => setEditingPost(editingPost === 'image' ? null : 'image')}
                      >
                        {editingPost === 'image' ? '✓ 完成編輯' : '✏️ 編輯指令'}
                      </button>
                    </div>

                    {editingPost === 'image' ? (
                      // 編輯模式
                      <div>
                        <div style={{ marginBottom: 20 }}>
                          <label style={{ fontSize: 14, color: '#999', marginBottom: 8, display: 'block' }}>英文提示詞</label>
                          <textarea
                            style={{ ...S.textarea, minHeight: 150, fontFamily: 'monospace' }}
                            value={imagePrompt.prompt_en || ''}
                            onChange={(e) => updateImagePrompt('prompt_en', e.target.value)}
                          />
                        </div>
                        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, 1fr)', gap: 20, marginBottom: 20 }}>
                          <div>
                            <label style={{ fontSize: 14, color: '#999', marginBottom: 8, display: 'block' }}>中文說明</label>
                            <textarea
                              style={{ ...S.textarea, minHeight: 100 }}
                              value={imagePrompt.prompt_zh || ''}
                              onChange={(e) => updateImagePrompt('prompt_zh', e.target.value)}
                            />
                          </div>
                          <div>
                            <label style={{ fontSize: 14, color: '#999', marginBottom: 8, display: 'block' }}>風格說明</label>
                            <textarea
                              style={{ ...S.textarea, minHeight: 100 }}
                              value={imagePrompt.style_notes || ''}
                              onChange={(e) => updateImagePrompt('style_notes', e.target.value)}
                            />
                          </div>
                        </div>
                        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, 1fr)', gap: 20 }}>
                          <div>
                            <label style={{ fontSize: 14, color: '#999', marginBottom: 8, display: 'block' }}>技術參數</label>
                            <input
                              type="text"
                              style={S.input}
                              value={imagePrompt.technical_specs || ''}
                              onChange={(e) => updateImagePrompt('technical_specs', e.target.value)}
                            />
                          </div>
                          <div>
                            <label style={{ fontSize: 14, color: '#999', marginBottom: 8, display: 'block' }}>負面提示詞</label>
                            <input
                              type="text"
                              style={S.input}
                              value={imagePrompt.negative_prompt || ''}
                              onChange={(e) => updateImagePrompt('negative_prompt', e.target.value)}
                            />
                          </div>
                        </div>
                      </div>
                    ) : (
                      // 顯示模式
                      <>
                        {/* Tab 切換 */}
                        <div style={{ display: 'flex', gap: 8, marginBottom: 20, borderBottom: '1px solid #2a2a3a', paddingBottom: 16 }}>
                          {[
                            { key: 'prompt', label: '📝 提示詞', show: true },
                            { key: 'outfit', label: '👗 穿搭配件', show: !!imagePrompt.outfit_details },
                            { key: 'pose', label: '🤸 姿勢動作', show: !!imagePrompt.pose_details },
                            { key: 'scene', label: '🏠 場景環境', show: !!imagePrompt.scene_details },
                            { key: 'pet', label: '🐾 寵物', show: imagePrompt.pet_details?.included }
                          ].filter(t => t.show).map(tab => (
                            <button
                              key={tab.key}
                              onClick={() => setImageDetailTab(tab.key)}
                              style={{
                                padding: '10px 18px',
                                borderRadius: 8,
                                border: 'none',
                                background: imageDetailTab === tab.key ? '#6366f1' : 'transparent',
                                color: imageDetailTab === tab.key ? '#fff' : '#888',
                                cursor: 'pointer',
                                fontSize: 13,
                                fontWeight: 500,
                                transition: 'all 0.2s'
                              }}
                            >
                              {tab.label}
                            </button>
                          ))}
                        </div>

                        {/* 提示詞 Tab */}
                        {imageDetailTab === 'prompt' && (
                          <>
                            <div style={{ background: '#0a0a0f', borderRadius: 12, padding: 20, marginBottom: 20 }}>
                              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 }}>
                                <h3 style={{ fontSize: 15 }}>🇺🇸 英文提示詞（可直接複製使用）</h3>
                                <button style={{ padding: '8px 16px', borderRadius: 8, background: '#6366f1', border: 'none', color: '#fff', cursor: 'pointer' }} onClick={() => { navigator.clipboard.writeText(imagePrompt.prompt_en + ' ' + imagePrompt.technical_specs); setSuccess('已複製！'); }}>📋 複製</button>
                              </div>
                              <pre style={{ background: '#1a1a24', borderRadius: 10, padding: 16, fontSize: 13, lineHeight: 1.7, whiteSpace: 'pre-wrap', wordBreak: 'break-word', fontFamily: 'monospace' }}>{imagePrompt.prompt_en}</pre>
                            </div>

                            {/* 中文說明 - 加大顯示 */}
                            <div style={{ background: '#0a0a0f', borderRadius: 12, padding: 20, marginBottom: 20 }}>
                              <h3 style={{ fontSize: 15, marginBottom: 12 }}>🇹🇼 中文說明（給員工理解畫面用）</h3>
                              <p style={{ color: '#ddd', lineHeight: 1.9, fontSize: 14 }}>{imagePrompt.prompt_zh}</p>
                              {imagePrompt.visual_concept && (
                                <div style={{ marginTop: 16, padding: '12px 16px', background: 'rgba(99, 102, 241, 0.15)', borderRadius: 8, borderLeft: '3px solid #6366f1' }}>
                                  <strong style={{ color: '#818cf8' }}>💡 視覺概念：</strong>
                                  <span style={{ color: '#ccc' }}>{imagePrompt.visual_concept}</span>
                                </div>
                              )}
                            </div>

                            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, 1fr)', gap: 20 }}>
                              <div><h4 style={{ fontSize: 14, color: '#999', marginBottom: 12 }}>🎨 風格說明</h4><p style={{ color: '#999' }}>{imagePrompt.style_notes}</p></div>
                              <div>
                                <h4 style={{ fontSize: 14, color: '#999', marginBottom: 12 }}>⚙️ 技術參數</h4>
                                <code style={{ display: 'block', background: '#0a0a0f', padding: '12px 16px', borderRadius: 8, fontFamily: 'monospace', color: '#818cf8' }}>{imagePrompt.technical_specs}</code>
                              </div>
                            </div>
                            {imagePrompt.negative_prompt && (
                              <div style={{ marginTop: 20 }}>
                                <h4 style={{ fontSize: 14, color: '#999', marginBottom: 12 }}>🚫 負面提示詞</h4>
                                <code style={{ display: 'block', background: '#0a0a0f', padding: '12px 16px', borderRadius: 8, fontFamily: 'monospace', color: '#f87171', fontSize: 12 }}>{imagePrompt.negative_prompt}</code>
                              </div>
                            )}
                          </>
                        )}

                        {/* 穿搭配件 Tab */}
                        {imageDetailTab === 'outfit' && imagePrompt.outfit_details && (
                          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, 1fr)', gap: 20 }}>
                            <div style={{ background: '#0a0a0f', borderRadius: 12, padding: 20 }}>
                              <h3 style={{ fontSize: 15, marginBottom: 16, color: '#818cf8' }}>👕 上身服裝</h3>
                              <p style={{ color: '#ddd', lineHeight: 1.8 }}>{imagePrompt.outfit_details.top}</p>
                            </div>
                            {imagePrompt.outfit_details.bottom && (
                              <div style={{ background: '#0a0a0f', borderRadius: 12, padding: 20 }}>
                                <h3 style={{ fontSize: 15, marginBottom: 16, color: '#818cf8' }}>👖 下身服裝</h3>
                                <p style={{ color: '#ddd', lineHeight: 1.8 }}>{imagePrompt.outfit_details.bottom}</p>
                              </div>
                            )}
                            {imagePrompt.outfit_details.footwear && (
                              <div style={{ background: '#0a0a0f', borderRadius: 12, padding: 20 }}>
                                <h3 style={{ fontSize: 15, marginBottom: 16, color: '#818cf8' }}>👟 鞋子</h3>
                                <p style={{ color: '#ddd', lineHeight: 1.8 }}>{imagePrompt.outfit_details.footwear}</p>
                              </div>
                            )}
                            <div style={{ background: '#0a0a0f', borderRadius: 12, padding: 20 }}>
                              <h3 style={{ fontSize: 15, marginBottom: 16, color: '#818cf8' }}>💍 配件</h3>
                              {imagePrompt.outfit_details.accessories?.length > 0 ? (
                                <ul style={{ listStyle: 'none', padding: 0, margin: 0 }}>
                                  {imagePrompt.outfit_details.accessories.map((acc, i) => (
                                    <li key={i} style={{ padding: '10px 14px', background: '#1a1a24', borderRadius: 8, marginBottom: 8, color: '#ccc', fontSize: 14 }}>
                                      {acc}
                                    </li>
                                  ))}
                                </ul>
                              ) : (
                                <p style={{ color: '#666' }}>無特別配件</p>
                              )}
                            </div>
                            {imagePrompt.outfit_details.color_scheme && (
                              <div style={{ background: '#0a0a0f', borderRadius: 12, padding: 20, gridColumn: 'span 2' }}>
                                <h3 style={{ fontSize: 15, marginBottom: 16, color: '#818cf8' }}>🎨 整體色彩搭配</h3>
                                <p style={{ color: '#ddd', lineHeight: 1.8 }}>{imagePrompt.outfit_details.color_scheme}</p>
                              </div>
                            )}
                          </div>
                        )}

                        {/* 姿勢動作 Tab */}
                        {imageDetailTab === 'pose' && imagePrompt.pose_details && (
                          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, 1fr)', gap: 20 }}>
                            <div style={{ background: '#0a0a0f', borderRadius: 12, padding: 20 }}>
                              <h3 style={{ fontSize: 15, marginBottom: 16, color: '#22c55e' }}>🧍 身體姿態</h3>
                              <p style={{ color: '#ddd', lineHeight: 1.8 }}>{imagePrompt.pose_details.body_position}</p>
                            </div>
                            <div style={{ background: '#0a0a0f', borderRadius: 12, padding: 20 }}>
                              <h3 style={{ fontSize: 15, marginBottom: 16, color: '#22c55e' }}>🤲 手部動作</h3>
                              <p style={{ color: '#ddd', lineHeight: 1.8 }}>{imagePrompt.pose_details.hand_gesture}</p>
                            </div>
                            {imagePrompt.pose_details.head_angle && (
                              <div style={{ background: '#0a0a0f', borderRadius: 12, padding: 20 }}>
                                <h3 style={{ fontSize: 15, marginBottom: 16, color: '#22c55e' }}>🙂 頭部角度</h3>
                                <p style={{ color: '#ddd', lineHeight: 1.8 }}>{imagePrompt.pose_details.head_angle}</p>
                              </div>
                            )}
                            <div style={{ background: '#0a0a0f', borderRadius: 12, padding: 20 }}>
                              <h3 style={{ fontSize: 15, marginBottom: 16, color: '#22c55e' }}>😊 表情</h3>
                              <p style={{ color: '#ddd', lineHeight: 1.8 }}>{imagePrompt.pose_details.facial_expression}</p>
                            </div>
                            {imagePrompt.pose_details.eye_direction && (
                              <div style={{ background: '#0a0a0f', borderRadius: 12, padding: 20 }}>
                                <h3 style={{ fontSize: 15, marginBottom: 16, color: '#22c55e' }}>👁️ 眼神方向</h3>
                                <p style={{ color: '#ddd', lineHeight: 1.8 }}>{imagePrompt.pose_details.eye_direction}</p>
                              </div>
                            )}
                            <div style={{ background: '#0a0a0f', borderRadius: 12, padding: 20 }}>
                              <h3 style={{ fontSize: 15, marginBottom: 16, color: '#22c55e' }}>📷 拍攝視角</h3>
                              <p style={{ color: '#ddd', lineHeight: 1.8 }}>{imagePrompt.pose_details.camera_perspective}</p>
                              {imagePrompt.pose_details.photo_feeling && (
                                <p style={{ color: '#888', marginTop: 8, fontSize: 13 }}>感覺：{imagePrompt.pose_details.photo_feeling}</p>
                              )}
                            </div>
                          </div>
                        )}

                        {/* 場景環境 Tab */}
                        {imageDetailTab === 'scene' && imagePrompt.scene_details && (
                          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, 1fr)', gap: 20 }}>
                            <div style={{ background: '#0a0a0f', borderRadius: 12, padding: 20 }}>
                              <h3 style={{ fontSize: 15, marginBottom: 16, color: '#f59e0b' }}>📍 場景地點</h3>
                              <p style={{ color: '#ddd', lineHeight: 1.8, fontSize: 16 }}>{imagePrompt.scene_details.location}</p>
                            </div>
                            <div style={{ background: '#0a0a0f', borderRadius: 12, padding: 20 }}>
                              <h3 style={{ fontSize: 15, marginBottom: 16, color: '#f59e0b' }}>💡 光線</h3>
                              <p style={{ color: '#ddd', lineHeight: 1.8 }}>{imagePrompt.scene_details.lighting}</p>
                            </div>
                            {imagePrompt.scene_details.time_of_day && (
                              <div style={{ background: '#0a0a0f', borderRadius: 12, padding: 20 }}>
                                <h3 style={{ fontSize: 15, marginBottom: 16, color: '#f59e0b' }}>🕐 時間感</h3>
                                <p style={{ color: '#ddd', lineHeight: 1.8 }}>{imagePrompt.scene_details.time_of_day}</p>
                              </div>
                            )}
                            {imagePrompt.scene_details.season && (
                              <div style={{ background: '#0a0a0f', borderRadius: 12, padding: 20 }}>
                                <h3 style={{ fontSize: 15, marginBottom: 16, color: '#f59e0b' }}>🍂 季節感</h3>
                                <p style={{ color: '#ddd', lineHeight: 1.8 }}>{imagePrompt.scene_details.season}</p>
                              </div>
                            )}
                            <div style={{ background: '#0a0a0f', borderRadius: 12, padding: 20 }}>
                              <h3 style={{ fontSize: 15, marginBottom: 16, color: '#f59e0b' }}>🎭 氛圍</h3>
                              <p style={{ color: '#ddd', lineHeight: 1.8 }}>{imagePrompt.scene_details.mood}</p>
                            </div>
                            {imagePrompt.scene_details.background_elements?.length > 0 && (
                              <div style={{ background: '#0a0a0f', borderRadius: 12, padding: 20 }}>
                                <h3 style={{ fontSize: 15, marginBottom: 16, color: '#f59e0b' }}>🖼️ 背景元素</h3>
                                <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
                                  {imagePrompt.scene_details.background_elements.map((elem, i) => (
                                    <span key={i} style={{ padding: '8px 14px', background: '#1a1a24', borderRadius: 6, color: '#ccc', fontSize: 13 }}>
                                      {elem}
                                    </span>
                                  ))}
                                </div>
                              </div>
                            )}
                            {imagePrompt.scene_details.props?.length > 0 && (
                              <div style={{ background: '#0a0a0f', borderRadius: 12, padding: 20, gridColumn: 'span 2' }}>
                                <h3 style={{ fontSize: 15, marginBottom: 16, color: '#f59e0b' }}>📦 道具/物件</h3>
                                <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
                                  {imagePrompt.scene_details.props.map((prop, i) => (
                                    <span key={i} style={{ padding: '8px 14px', background: '#1a1a24', borderRadius: 6, color: '#ccc', fontSize: 13 }}>
                                      {prop}
                                    </span>
                                  ))}
                                </div>
                              </div>
                            )}
                          </div>
                        )}

                        {/* 寵物 Tab */}
                        {imageDetailTab === 'pet' && imagePrompt.pet_details?.included && (
                          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, 1fr)', gap: 20 }}>
                            <div style={{ background: '#0a0a0f', borderRadius: 12, padding: 20 }}>
                              <h3 style={{ fontSize: 15, marginBottom: 16, color: '#ec4899' }}>🐾 寵物種類</h3>
                              <p style={{ color: '#ddd', lineHeight: 1.8, fontSize: 16 }}>{imagePrompt.pet_details.type}</p>
                              {imagePrompt.pet_details.breed && (
                                <p style={{ color: '#888', marginTop: 8, fontSize: 13 }}>品種：{imagePrompt.pet_details.breed}</p>
                              )}
                            </div>
                            <div style={{ background: '#0a0a0f', borderRadius: 12, padding: 20 }}>
                              <h3 style={{ fontSize: 15, marginBottom: 16, color: '#ec4899' }}>🎨 毛色外觀</h3>
                              <p style={{ color: '#ddd', lineHeight: 1.8 }}>{imagePrompt.pet_details.color}</p>
                            </div>
                            <div style={{ background: '#0a0a0f', borderRadius: 12, padding: 20 }}>
                              <h3 style={{ fontSize: 15, marginBottom: 16, color: '#ec4899' }}>🏃 寵物動作</h3>
                              <p style={{ color: '#ddd', lineHeight: 1.8 }}>{imagePrompt.pet_details.action}</p>
                            </div>
                            <div style={{ background: '#0a0a0f', borderRadius: 12, padding: 20 }}>
                              <h3 style={{ fontSize: 15, marginBottom: 16, color: '#ec4899' }}>💕 與人互動</h3>
                              <p style={{ color: '#ddd', lineHeight: 1.8 }}>{imagePrompt.pet_details.interaction}</p>
                            </div>
                          </div>
                        )}
                      </>
                    )}

                    <div style={{ display: 'flex', gap: 16, justifyContent: 'center', marginTop: 32 }}>
                      <button style={S.greenBtn} onClick={saveToGoogleSheets}>📊 儲存到 Google Sheets</button>
                      <button style={S.primaryBtn} onClick={() => setSuccess('完成！可以複製使用了')}>✓ 完成</button>
                      <button style={S.secondaryBtn} onClick={resetContent}>🔄 建立新內容</button>
                    </div>
                  </div>
                )}
              </div>
            )}
          </div>
        )}

        {/* Guide Page - 使用說明 */}
        {view === 'guide' && (
          <div>
            <h1 style={S.pageTitle}>使用說明</h1>
            <p style={S.pageSubtitle}>快速了解系統功能與操作方式</p>

            {/* 快速開始 */}
            <div style={{ ...S.card, marginBottom: 24, background: 'linear-gradient(135deg, rgba(99,102,241,0.1), rgba(168,85,247,0.1))' }}>
              <h2 style={{ fontSize: 20, marginBottom: 16, display: 'flex', alignItems: 'center', gap: 10 }}>
                <span style={{ fontSize: 28 }}>🚀</span> 快速開始
              </h2>
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: 16 }}>
                <div style={{ background: '#1a1a24', borderRadius: 12, padding: 20, textAlign: 'center' }}>
                  <div style={{ fontSize: 32, marginBottom: 12 }}>1️⃣</div>
                  <div style={{ fontWeight: 600, marginBottom: 8 }}>建立網紅</div>
                  <div style={{ color: '#999', fontSize: 13 }}>設定人設、風格、語言</div>
                </div>
                <div style={{ background: '#1a1a24', borderRadius: 12, padding: 20, textAlign: 'center' }}>
                  <div style={{ fontSize: 32, marginBottom: 12 }}>2️⃣</div>
                  <div style={{ fontWeight: 600, marginBottom: 8 }}>選擇主題</div>
                  <div style={{ color: '#999', fontSize: 13 }}>AI 產生或從主題庫選</div>
                </div>
                <div style={{ background: '#1a1a24', borderRadius: 12, padding: 20, textAlign: 'center' }}>
                  <div style={{ fontSize: 32, marginBottom: 12 }}>3️⃣</div>
                  <div style={{ fontWeight: 600, marginBottom: 8 }}>產生貼文</div>
                  <div style={{ color: '#999', fontSize: 13 }}>四平台一次產生</div>
                </div>
                <div style={{ background: '#1a1a24', borderRadius: 12, padding: 20, textAlign: 'center' }}>
                  <div style={{ fontSize: 32, marginBottom: 12 }}>4️⃣</div>
                  <div style={{ fontWeight: 600, marginBottom: 8 }}>複製使用</div>
                  <div style={{ color: '#999', fontSize: 13 }}>編輯後複製到平台</div>
                </div>
              </div>
            </div>

            {/* 功能說明 */}
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, 1fr)', gap: 24, marginBottom: 24 }}>

              {/* 語言選擇說明 - 新增 */}
              <div style={{ ...S.card, gridColumn: 'span 2', background: 'linear-gradient(135deg, rgba(99,102,241,0.1), rgba(168,85,247,0.1))' }}>
                <h2 style={{ fontSize: 18, marginBottom: 16, display: 'flex', alignItems: 'center', gap: 10 }}>
                  <span style={{ fontSize: 24 }}>🌐</span> 語言選擇說明
                </h2>
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, 1fr)', gap: 24 }}>
                  <div style={{ color: '#999', fontSize: 14, lineHeight: 1.8 }}>
                    <p style={{ marginBottom: 12 }}><strong style={{ color: '#fff' }}>選擇語言的規則：</strong></p>
                    <p>• 建立網紅時，選擇<strong style={{ color: '#818cf8' }}>貼文要使用的語言</strong></p>
                    <p>• 例如：貼文要發英文 → 選「🇺🇸 美式英文」</p>
                    <p>• 例如：貼文要發日文 → 選「🇯🇵 日文」</p>
                    <p>• 例如：貼文要發中文 → 選「🇹🇼 繁體中文」</p>
                  </div>
                  <div style={{ color: '#999', fontSize: 14, lineHeight: 1.8 }}>
                    <p style={{ marginBottom: 12 }}><strong style={{ color: '#22c55e' }}>🇹🇼 中文翻譯功能：</strong></p>
                    <p>• 當語言<strong style={{ color: '#fff' }}>不是繁體中文</strong>時，系統會自動提供中文翻譯</p>
                    <p>• 主題卡片會顯示<span style={{ color: '#22c55e' }}>綠色翻譯標籤</span></p>
                    <p>• 貼文結果會顯示<span style={{ color: '#22c55e' }}>中文對照區塊</span></p>
                    <p>• 方便不懂外語的員工理解內容</p>
                  </div>
                </div>
                <div style={{ marginTop: 16, padding: '12px 16px', background: '#1a1a24', borderRadius: 8, fontSize: 13, color: '#ccc' }}>
                  💡 <strong>範例：</strong>如果你的 VTuber 要經營海外英文粉絲，選「美式英文」→ 系統產生英文貼文 + 中文翻譯讓你參考
                </div>
              </div>

              {/* 網紅管理 */}
              <div style={S.card}>
                <h2 style={{ fontSize: 18, marginBottom: 16, display: 'flex', alignItems: 'center', gap: 10 }}>
                  <span style={{ fontSize: 24 }}>◉</span> 網紅管理
                </h2>
                <div style={{ color: '#999', fontSize: 14, lineHeight: 1.8 }}>
                  <p style={{ marginBottom: 12 }}><strong style={{ color: '#fff' }}>建立網紅時，建議填寫：</strong></p>
                  <p>• <strong style={{ color: '#818cf8' }}>基本資料</strong>：名稱、語言、人設背景、性格特性</p>
                  <p>• <strong style={{ color: '#818cf8' }}>文案風格</strong>：說話風格（如：不用驚嘆號、少用emoji）</p>
                  <p>• <strong style={{ color: '#818cf8' }}>內容主題</strong>：固定的內容方向，讓 AI 參考</p>
                  <p>• <strong style={{ color: '#818cf8' }}>禁止事項</strong>：不想出現的內容類型</p>
                  <p style={{ marginTop: 12, padding: '10px 14px', background: '#1a1a24', borderRadius: 8, fontSize: 13 }}>
                    💡 人設越詳細，產生的內容越符合期待
                  </p>
                </div>
              </div>

              {/* 內容產生 */}
              <div style={S.card}>
                <h2 style={{ fontSize: 18, marginBottom: 16, display: 'flex', alignItems: 'center', gap: 10 }}>
                  <span style={{ fontSize: 24 }}>◇</span> 內容產生
                </h2>
                <div style={{ color: '#999', fontSize: 14, lineHeight: 1.8 }}>
                  <p style={{ marginBottom: 12 }}><strong style={{ color: '#fff' }}>步驟流程：</strong></p>
                  <p>1. 選擇要產生內容的網紅</p>
                  <p>2. 點「✦ 產生一週主題」或從主題庫選擇</p>
                  <p>3. 點擊主題卡片，進入貼文產生</p>
                  <p>4. 點「✦ 產生四平台貼文」</p>
                  <p>5. 可編輯內容，然後複製使用</p>
                  <p>6. 點「✦ 產生圖片指令」取得 AI 圖片提示詞</p>
                  <p style={{ marginTop: 12, padding: '10px 14px', background: '#1a1a24', borderRadius: 8, fontSize: 13 }}>
                    💡 每次產生都會有不同變化，不滿意可重新產生
                  </p>
                </div>
              </div>

              {/* 主題庫 */}
              <div style={S.card}>
                <h2 style={{ fontSize: 18, marginBottom: 16, display: 'flex', alignItems: 'center', gap: 10 }}>
                  <span style={{ fontSize: 24 }}>📚</span> 主題庫
                </h2>
                <div style={{ color: '#999', fontSize: 14, lineHeight: 1.8 }}>
                  <p style={{ marginBottom: 12 }}><strong style={{ color: '#fff' }}>儲存好主題，下次直接用：</strong></p>
                  <p><strong style={{ color: '#22c55e' }}>儲存主題：</strong></p>
                  <p>• 產生主題後，勾選想保留的（右上角 ☑️）</p>
                  <p>• 點「💾 儲存 X 個主題」</p>
                  <p style={{ marginTop: 8 }}><strong style={{ color: '#22c55e' }}>使用主題庫：</strong></p>
                  <p>• 在步驟二點「📚 主題庫」</p>
                  <p>• 點「使用這個主題」直接產生貼文</p>
                  <p style={{ marginTop: 12, padding: '10px 14px', background: '#1a1a24', borderRadius: 8, fontSize: 13 }}>
                    💡 好的主題可以重複使用，節省時間
                  </p>
                </div>
              </div>

              {/* 編輯功能 */}
              <div style={S.card}>
                <h2 style={{ fontSize: 18, marginBottom: 16, display: 'flex', alignItems: 'center', gap: 10 }}>
                  <span style={{ fontSize: 24 }}>✏️</span> 編輯與複製
                </h2>
                <div style={{ color: '#999', fontSize: 14, lineHeight: 1.8 }}>
                  <p style={{ marginBottom: 12 }}><strong style={{ color: '#fff' }}>微調 AI 產生的內容：</strong></p>
                  <p><strong style={{ color: '#818cf8' }}>編輯貼文：</strong></p>
                  <p>• 點各平台的「✏️ 編輯」按鈕</p>
                  <p>• 修改內容和 Hashtag</p>
                  <p>• 點「✓ 完成」儲存修改</p>
                  <p style={{ marginTop: 8 }}><strong style={{ color: '#818cf8' }}>複製貼文：</strong></p>
                  <p>• 點「📋 複製貼文」</p>
                  <p>• 直接貼到社群平台發布</p>
                  <p style={{ marginTop: 12, padding: '10px 14px', background: '#1a1a24', borderRadius: 8, fontSize: 13 }}>
                    💡 AI 產生的內容建議微調後再使用
                  </p>
                </div>
              </div>
            </div>

            {/* 平台格式說明 */}
            <div style={{ ...S.card, marginBottom: 24 }}>
              <h2 style={{ fontSize: 18, marginBottom: 20, display: 'flex', alignItems: 'center', gap: 10 }}>
                <span style={{ fontSize: 24 }}>📱</span> 四平台格式說明
              </h2>
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: 16 }}>
                <div style={{ background: '#1877f2', borderRadius: 12, padding: 20 }}>
                  <div style={{ fontSize: 24, fontWeight: 700, marginBottom: 12 }}>f</div>
                  <div style={{ fontWeight: 600, marginBottom: 8 }}>Facebook</div>
                  <div style={{ fontSize: 13, opacity: 0.9 }}>
                    <p>字數：200-350字</p>
                    <p>Hashtag：文末 4-5個</p>
                    <p>風格：沉穩、有層次</p>
                  </div>
                </div>
                <div style={{ background: 'linear-gradient(135deg, #833AB4, #E1306C, #F77737)', borderRadius: 12, padding: 20 }}>
                  <div style={{ fontSize: 24, marginBottom: 12 }}>📷</div>
                  <div style={{ fontWeight: 600, marginBottom: 8 }}>Instagram</div>
                  <div style={{ fontSize: 13, opacity: 0.9 }}>
                    <p>字數：50-90字</p>
                    <p>Hashtag：文末 4-5個</p>
                    <p>風格：極簡、金句感</p>
                  </div>
                </div>
                <div style={{ background: '#000', border: '1px solid #333', borderRadius: 12, padding: 20 }}>
                  <div style={{ fontSize: 24, fontWeight: 700, marginBottom: 12 }}>@</div>
                  <div style={{ fontWeight: 600, marginBottom: 8 }}>Threads</div>
                  <div style={{ fontSize: 13, opacity: 0.9 }}>
                    <p>字數：70-120字</p>
                    <p>Hashtag：<strong>文首</strong> 1個</p>
                    <p>風格：自我對話感</p>
                  </div>
                </div>
                <div style={{ background: '#000', border: '1px solid #333', borderRadius: 12, padding: 20 }}>
                  <div style={{ fontSize: 24, fontWeight: 700, marginBottom: 12 }}>𝕏</div>
                  <div style={{ fontWeight: 600, marginBottom: 8 }}>X (Twitter)</div>
                  <div style={{ fontSize: 13, opacity: 0.9 }}>
                    <p>字數：40-60字</p>
                    <p>Hashtag：文末 2-3個</p>
                    <p>風格：一句話觀察</p>
                  </div>
                </div>
              </div>
            </div>

            {/* 常見問題 */}
            <div style={S.card}>
              <h2 style={{ fontSize: 18, marginBottom: 20, display: 'flex', alignItems: 'center', gap: 10 }}>
                <span style={{ fontSize: 24 }}>❓</span> 常見問題
              </h2>
              <div style={{ display: 'grid', gap: 16 }}>
                <div style={{ background: '#1a1a24', borderRadius: 12, padding: 20 }}>
                  <div style={{ fontWeight: 600, marginBottom: 8, color: '#818cf8' }}>Q：產生的內容每次都很像？</div>
                  <div style={{ color: '#999', fontSize: 14 }}>
                    系統已內建隨機變化，每次會有不同風格。如果還是相似，可以點「🔄 重新產生」，或調整網紅的「文案風格規範」讓 AI 有更多參考。
                  </div>
                </div>
                <div style={{ background: '#1a1a24', borderRadius: 12, padding: 20 }}>
                  <div style={{ fontWeight: 600, marginBottom: 8, color: '#818cf8' }}>Q：看不懂英文文案怎麼辦？</div>
                  <div style={{ color: '#999', fontSize: 14 }}>
                    當網紅設定的語言不是繁體中文時（如英文、日文），系統會自動產生「🇹🇼 中文翻譯」對照。你可以在貼文結果區看到綠色的翻譯區塊，點右上角的開關可以顯示/隱藏翻譯。
                  </div>
                </div>
                <div style={{ background: '#1a1a24', borderRadius: 12, padding: 20 }}>
                  <div style={{ fontWeight: 600, marginBottom: 8, color: '#818cf8' }}>Q：主題庫是空的？</div>
                  <div style={{ color: '#999', fontSize: 14 }}>
                    主題庫需要手動儲存。產生主題後，勾選想保留的主題，點「💾 儲存」按鈕即可。
                  </div>
                </div>
                <div style={{ background: '#1a1a24', borderRadius: 12, padding: 20 }}>
                  <div style={{ fontWeight: 600, marginBottom: 8, color: '#818cf8' }}>Q：圖片指令怎麼用？</div>
                  <div style={{ color: '#999', fontSize: 14 }}>
                    複製英文提示詞，貼到 Midjourney 或其他 AI 圖片生成工具（如 Leonardo AI、Stable Diffusion），就能生成對應的圖片。新版指令更詳細，包含穿搭、配件、動作、場景等細節。
                  </div>
                </div>
                <div style={{ background: '#1a1a24', borderRadius: 12, padding: 20 }}>
                  <div style={{ fontWeight: 600, marginBottom: 8, color: '#818cf8' }}>Q：圖片指令的詳細資訊怎麼看？</div>
                  <div style={{ color: '#999', fontSize: 14 }}>
                    產生圖片指令後，可以點上方的 Tab 切換查看：「📝 提示詞」看完整指令、「👗 穿搭配件」看服裝細節、「🤸 姿勢動作」看人物姿態、「🏠 場景環境」看背景設定。如果有寵物還會出現「🐾 寵物」Tab。
                  </div>
                </div>
                <div style={{ background: '#1a1a24', borderRadius: 12, padding: 20 }}>
                  <div style={{ fontWeight: 600, marginBottom: 8, color: '#818cf8' }}>Q：可以修改 AI 產生的內容嗎？</div>
                  <div style={{ color: '#999', fontSize: 14 }}>
                    可以！點各平台的「✏️ 編輯」按鈕就能修改。建議 AI 產生後都微調一下，加入當下的情境或個人風格。
                  </div>
                </div>
              </div>
            </div>

            {/* 小技巧 */}
            <div style={{ ...S.card, marginTop: 24, background: 'linear-gradient(135deg, rgba(34,197,94,0.1), rgba(16,185,129,0.1))' }}>
              <h2 style={{ fontSize: 18, marginBottom: 16, display: 'flex', alignItems: 'center', gap: 10 }}>
                <span style={{ fontSize: 24 }}>💡</span> 小技巧
              </h2>
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, 1fr)', gap: 12 }}>
                <div style={{ display: 'flex', alignItems: 'flex-start', gap: 10, color: '#999', fontSize: 14 }}>
                  <span style={{ color: '#22c55e' }}>✓</span>
                  <span>善用主題庫，好主題可以重複使用</span>
                </div>
                <div style={{ display: 'flex', alignItems: 'flex-start', gap: 10, color: '#999', fontSize: 14 }}>
                  <span style={{ color: '#22c55e' }}>✓</span>
                  <span>人設填越詳細，產出品質越好</span>
                </div>
                <div style={{ display: 'flex', alignItems: 'flex-start', gap: 10, color: '#999', fontSize: 14 }}>
                  <span style={{ color: '#22c55e' }}>✓</span>
                  <span>設定「禁止事項」避免不想要的內容</span>
                </div>
                <div style={{ display: 'flex', alignItems: 'flex-start', gap: 10, color: '#999', fontSize: 14 }}>
                  <span style={{ color: '#22c55e' }}>✓</span>
                  <span>AI 內容建議微調後再發布</span>
                </div>
                <div style={{ display: 'flex', alignItems: 'flex-start', gap: 10, color: '#999', fontSize: 14 }}>
                  <span style={{ color: '#22c55e' }}>✓</span>
                  <span>不滿意就重新產生，每次都有變化</span>
                </div>
                <div style={{ display: 'flex', alignItems: 'flex-start', gap: 10, color: '#999', fontSize: 14 }}>
                  <span style={{ color: '#22c55e' }}>✓</span>
                  <span>記得儲存到 Google Sheets 做紀錄</span>
                </div>
              </div>
            </div>

          </div>
        )}

      </main>
    </div>
  );
}

export default function App() {
  const [user, setUser] = useState(null);
  const [error, setError] = useState('');

  return (
    <div>
      <style>{cssStyles}</style>
      {!user ? (
        <LoginPage onLogin={setUser} error={error} setError={setError} />
      ) : (
        <Dashboard user={user} onLogout={() => setUser(null)} />
      )}
    </div>
  );
}