const API_BASE = 'https://api.alquran.cloud/v1';

let state = {
    surahs: JSON.parse(localStorage.getItem('surahs') || '[]'),
    recentListens: JSON.parse(localStorage.getItem('quran_recent_listens') || '[]'),
    bookmarks: JSON.parse(localStorage.getItem('quran_bookmarks') || '[]'),
    repeatSurah: false,
    playbackSpeed: 1.0,
    sleepTimer: null,
    currentSurah: null,
    autoScroll: true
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

    if (state.recentListens.length > 0) {
        const last = state.recentListens[0];
        html += `
            <div class="surah-card" style="border-color: var(--accent-gold)" onclick="loadSurah(${last.surahNumber}, ${last.currentTime}, ${last.ayahNumber || 1})">
                <strong>آخر استماع: ${last.arabicName}</strong><br>
                <small>${formatTime(last.currentTime)} • آية ${last.ayahNumber || 1}</small>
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

window.loadSurah = async (num, seekTime = 0, ayahNumber = 1) => {
    state.currentSurah = state.surahs.find(s => s.number === num);
    const audio = document.getElementById('audio');

    // Update Recent Listens
    updateRecentListens(num, seekTime, ayahNumber);

    audio.src = `https://server11.mp3quran.net/sds/${String(num).padStart(3, '0')}.mp3`;
    audio.currentTime = seekTime;

    // UI Updates
    document.getElementById('custom-player').classList.remove('hidden');
    document.getElementById('player-surah-name').textContent = state.currentSurah.name;

    // Render Reader
    renderSurahReader(num, ayahNumber);

    audio.play();
};

function updateRecentListens(num, currentTime, ayahNumber) {
    const surah = state.surahs.find(s => s.number === num);
    const newEntry = {
        surahNumber: num,
        arabicName: surah.name,
        englishName: surah.englishName,
        currentTime: currentTime,
        duration: 0,
        ayahNumber: ayahNumber,
        updatedAt: Date.now()
    };

    state.recentListens = [newEntry, ...state.recentListens.filter(s => s.surahNumber !== num)].slice(0, 3);
    localStorage.setItem('quran_recent_listens', JSON.stringify(state.recentListens));
}

async function renderSurahReader(num, startAyah = 1) {
    const res = await fetch(`${API_BASE}/surah/${num}/ar.alafasy`);
    const data = await res.json();
    const ayahs = data.data.ayahs;

    document.getElementById('content').innerHTML = `
        <div class="reader-container" id="reader">
            ${ayahs.map(a => `<span class="ayah-item" data-ayah="${a.numberInSurah}" onclick="seekToAyah(${a.numberInSurah})">${a.text} (${a.numberInSurah})</span>`).join(' ')}
        </div>
    `;

    // Auto-scroll logic could be added here
}

window.seekToAyah = (num) => {
    // Basic implementation: seek to start of audio (or estimate timestamp)
    console.log(`Seeking to ayah ${num}`);
    const audio = document.getElementById('audio');
    // Actual implementation would need mapping ayah to timestamp
    // For now, highlight the ayah
    document.querySelectorAll('.ayah-item').forEach(el => el.classList.remove('active-ayah'));
    document.querySelector(`[data-ayah="${num}"]`).classList.add('active-ayah');
};

function setupAudioEvents() {
    const audio = document.getElementById('audio');
    const playPauseBtn = document.getElementById('play-pause-btn');
    const seekBar = document.getElementById('seek-bar');
    const timeDisplay = document.getElementById('player-time-display');

    playPauseBtn.addEventListener('click', () => {
        if (audio.paused) {
            audio.play();
            playPauseBtn.textContent = '⏸';
        } else {
            audio.pause();
            playPauseBtn.textContent = '▶️';
        }
    });

    audio.addEventListener('timeupdate', () => {
        seekBar.value = (audio.currentTime / audio.duration) * 100 || 0;
        timeDisplay.textContent = `${formatTime(audio.currentTime)} / ${formatTime(audio.duration || 0)}`;

        // Update recent listen periodically
        if (Math.floor(audio.currentTime) % 3 === 0) {
            updateRecentListens(state.currentSurah.number, audio.currentTime, 1); // Simplified ayah update
        }
    });

    seekBar.addEventListener('input', () => {
        audio.currentTime = (seekBar.value / 100) * audio.duration;
    });

    document.getElementById('bookmark-btn').addEventListener('click', () => {
        const bookmark = {
            surahNumber: state.currentSurah.number,
            arabicName: state.currentSurah.name,
            ayahNumber: 1, // Need to track active ayah
            currentTime: audio.currentTime
        };
        state.bookmarks.push(bookmark);
        localStorage.setItem('quran_bookmarks', JSON.stringify(state.bookmarks));
        alert('تم حفظ الموضع!');
    });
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
        ${state.recentListens.length > 0 ? state.recentListens.map(item => `
            <div class="surah-card" onclick="loadSurah(${item.surahNumber}, ${item.currentTime}, ${item.ayahNumber})">
                <strong>${item.arabicName}</strong><br>
                <small>${formatTime(item.currentTime)} • آية ${item.ayahNumber || 1}</small>
            </div>
        `).join('') : '<p>لا توجد محفوظات</p>'}`;
}

function renderSettings() { document.getElementById('content').innerHTML = '<h2>الإعدادات</h2>'; }

init();
