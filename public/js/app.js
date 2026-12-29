
const API_BASE = 'https://api.alquran.cloud/v1';

// State
let state = {
    surahs: [],
    bookmarks: JSON.parse(localStorage.getItem('bookmarks') || '[]'),
    lastRead: JSON.parse(localStorage.getItem('lastRead') || '{}'),
    fontSize: localStorage.getItem('fontSize') || '18px',
    autoPlay: localStorage.getItem('autoPlay') === 'true'
};

async function init() {
    const cachedSurahs = localStorage.getItem('surahs');
    if (cachedSurahs) {
        state.surahs = JSON.parse(cachedSurahs);
    } else {
        const res = await fetch(`${API_BASE}/surah`);
        const data = await res.json();
        state.surahs = data.data;
        localStorage.setItem('surahs', JSON.stringify(state.surahs));
    }

    renderApp();
    setupTabs();
    setupPlayer();
}

function renderApp() {
    renderSurahList();
}

function renderSurahList() {
    const content = document.getElementById('content');
    content.innerHTML = `
        <div class="search-box">
            <input type="text" id="search" placeholder="ابحث عن سورة...">
        </div>
        <ul id="surah-list">
            ${state.surahs.map(s => `
                <li onclick="loadSurah(${s.number})">
                    <span class="number">${s.number}</span>
                    <span class="name-ar">${s.name}</span>
                    <span class="name-en">${s.englishName}</span>
                    <span class="type">${s.revelationType === 'Meccan' ? 'مكي' : 'مدني'}</span>
                </li>
            `).join('')}
        </ul>
    `;

    document.getElementById('search').addEventListener('input', e => {
        const term = e.target.value.toLowerCase();
        document.querySelectorAll('#surah-list li').forEach(li => {
            li.style.display = li.textContent.includes(term) ? '' : 'none';
        });
    });
}

window.loadSurah = async (num) => {
    const res = await fetch(`${API_BASE}/surah/${num}/quran-uthmani`);
    const data = await res.json();
    const surah = data.data;

    const content = document.getElementById('content');
    content.innerHTML = `
        <div class="reader">
            <h2>${surah.name}</h2>
            <p>${surah.ayahs.map(a => `<span class="ayah">${a.text}</span>`).join(' ')}</p>
        </div>
    `;
    state.lastRead = { num, name: surah.name };
    localStorage.setItem('lastRead', JSON.stringify(state.lastRead));

    // Mini player update
    const player = document.getElementById('mini-player');
    player.classList.remove('hidden');
    player.innerHTML = `
        <audio id="audio" src="https://server11.mp3quran.net/sds/${String(num).padStart(3, '0')}.mp3" controls></audio>
        <button onclick="document.getElementById('audio').play()">Play</button>
        <button onclick="document.getElementById('audio').pause()">Pause</button>
    `;
};

function setupTabs() {
    document.querySelectorAll('.bottom-nav button').forEach(btn => {
        btn.addEventListener('click', () => {
            const tab = btn.dataset.tab;
            if (tab === 'surahs') renderSurahList();
            else if (tab === 'bookmarks') renderBookmarks();
            else if (tab === 'settings') renderSettings();
        });
    });
}

function renderBookmarks() {
    const content = document.getElementById('content');
    content.innerHTML = `<h2>المحفوظات</h2>
        <div class="card">آخر قراءة: ${state.lastRead.name || 'لا يوجد'}</div>
        <ul>${state.bookmarks.map(b => `<li>${b}</li>`).join('')}</ul>
    `;
}

function renderSettings() {
    const content = document.getElementById('content');
    content.innerHTML = `
        <h2>الإعدادات</h2>
        <button onclick="exportData()">تصدير البيانات</button>
        <button onclick="importData()">استيراد البيانات</button>
        <button onclick="clearCache()">مسح الكاش</button>
    `;
}

window.exportData = () => {
    const data = JSON.stringify(state);
    const blob = new Blob([data], {type: 'application/json'});
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'quran_backup.json';
    a.click();
};

window.importData = () => {
    const input = document.createElement('input');
    input.type = 'file';
    input.onchange = e => {
        const file = e.target.files[0];
        const reader = new FileReader();
        reader.onload = e => {
            state = JSON.parse(e.target.result);
            localStorage.setItem('bookmarks', JSON.stringify(state.bookmarks));
            localStorage.setItem('lastRead', JSON.stringify(state.lastRead));
            renderApp();
        };
        reader.readAsText(file);
    };
    input.click();
};

window.clearCache = () => {
    localStorage.clear();
    location.reload();
};

function setupPlayer() {}

init();
