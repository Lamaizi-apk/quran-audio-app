const API_BASE = 'https://api.alquran.cloud/v1';

let state = {
    surahs: JSON.parse(localStorage.getItem('surahs') || '[]'),
    lastPlayed: JSON.parse(localStorage.getItem('quran_last_played') || '{}'),
    autoPlay: true
};

async function init() {
    if (state.surahs.length === 0) {
        const res = await fetch(`${API_BASE}/surah`);
        const data = await res.json();
        state.surahs = data.data;
        localStorage.setItem('surahs', JSON.stringify(state.surahs));
    }
    renderApp();
    setupAudioEvents();
}

function renderApp() {
    renderSurahList();
}

function renderSurahList() {
    const content = document.getElementById('content');
    let html = '<div class="search-box"><input type="text" id="search" placeholder="ابحث عن سورة..."></div>';

    if (state.lastPlayed.surahNumber) {
        html += `
            <div class="surah-card" style="border-color: var(--accent-gold)" onclick="loadSurah(${state.lastPlayed.surahNumber}, ${state.lastPlayed.currentTime})">
                <strong>متابعة الاستماع: ${state.lastPlayed.arabicName}</strong>
                <span>${formatTime(state.lastPlayed.currentTime)}</span>
            </div>
        `;
    }

    html += '<div id="surah-list">';
    html += state.surahs.map(s => `
        <div class="surah-card" onclick="loadSurah(${s.number})">
            <span class="surah-num">${s.number}</span>
            <div>
                <strong>${s.name}</strong><br>
                <small>${s.englishName} • ${s.revelationType === 'Meccan' ? 'مكي' : 'مدني'}</small>
            </div>
        </div>
    `).join('');
    html += '</div>';
    content.innerHTML = html;

    document.getElementById('search').addEventListener('input', e => {
        const term = e.target.value.toLowerCase();
        document.querySelectorAll('.surah-card').forEach(card => {
            card.style.display = card.textContent.includes(term) ? 'flex' : 'none';
        });
    });
}

window.loadSurah = async (num, seekTime = 0) => {
    const surah = state.surahs.find(s => s.number === num);
    const audio = document.getElementById('audio');
    audio.src = `https://server11.mp3quran.net/sds/${String(num).padStart(3, '0')}.mp3`;
    audio.currentTime = seekTime;
    audio.play();
    document.getElementById('player-container').classList.remove('hidden');
    document.getElementById('player-name').textContent = surah.name;

    clearInterval(window.saveInterval);
    window.saveInterval = setInterval(() => {
        state.lastPlayed = {
            surahNumber: num,
            arabicName: surah.name,
            currentTime: audio.currentTime,
            updatedAt: Date.now()
        };
        localStorage.setItem('quran_last_played', JSON.stringify(state.lastPlayed));
    }, 3000);
};

function setupAudioEvents() {
    const audio = document.getElementById('audio');
    audio.onended = () => {
        if (state.autoPlay && state.lastPlayed.surahNumber < 114) {
            loadSurah(state.lastPlayed.surahNumber + 1);
        }
    };
}

function formatTime(seconds) {
    const mins = Math.floor(seconds / 60);
    const secs = Math.floor(seconds % 60);
    return `${mins}:${secs.toString().padStart(2, '0')}`;
}

document.querySelectorAll('.bottom-nav button').forEach(btn => {
    btn.addEventListener('click', (e) => {
        document.querySelectorAll('.bottom-nav button').forEach(b => b.classList.remove('active'));
        btn.classList.add('active');
        const tab = btn.dataset.tab;
        if (tab === 'surahs') renderSurahList();
        else if (tab === 'bookmarks') renderBookmarks();
        else if (tab === 'settings') renderSettings();
    });
});

function renderBookmarks() {
    document.getElementById('content').innerHTML = `<h2>المحفوظات</h2>
        ${state.lastPlayed.surahNumber ? `
            <div class="surah-card" style="border-color: var(--accent-gold)" onclick="loadSurah(${state.lastPlayed.surahNumber}, ${state.lastPlayed.currentTime})">
                <strong>آخر استماع: ${state.lastPlayed.arabicName}</strong>
                <span>${formatTime(state.lastPlayed.currentTime)}</span>
            </div>` : '<p>لا توجد محفوظات</p>'}`;
}

function renderSettings() { document.getElementById('content').innerHTML = '<h2>الإعدادات</h2>'; }

init();
