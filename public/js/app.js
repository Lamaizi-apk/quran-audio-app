const API_BASE = 'https://api.alquran.cloud/v1';

let state = {
    surahs: JSON.parse(localStorage.getItem('surahs') || '[]'),
    recentListens: JSON.parse(localStorage.getItem('quran_recent_listens') || '[]'),
    bookmarks: JSON.parse(localStorage.getItem('quran_bookmarks') || '[]'),
    repeatSurah: false,
    autoPlayNext: true,
    playbackSpeed: 1.0,
    sleepTimer: null,
    currentSurah: null,
    autoScroll: true,
    ayahMap: []
};

async function init() {
    if (state.surahs.length === 0 || state.surahs.length !== 114) {
        const res = await fetch(`${API_BASE}/surah`);
        const data = await res.json();
        state.surahs = data.data.sort((a, b) => a.number - b.number);
        localStorage.setItem('surahs', JSON.stringify(state.surahs));
    }
    renderApp();
    setupAudioEvents();
    setupSearchEvents();
    setupMusicControls();
}

function setupMusicControls() {
    if (window.Capacitor && Capacitor.Plugins && Capacitor.Plugins.MusicControls) {
        Capacitor.Plugins.MusicControls.addListener('controlsNotification', (info) => {
            const audio = document.getElementById('audio');
            if (info.message === 'play') audio.play();
            else if (info.message === 'pause') audio.pause();
            else if (info.message === 'next') document.getElementById('next-btn').click();
            else if (info.message === 'prev') document.getElementById('prev-btn').click();
            else if (info.message === 'close') {
                audio.pause();
                Capacitor.Plugins.MusicControls.destroy();
            }
        });
    }
}

function updateMusicControls(isPlaying) {
    if (state.currentSurah && window.Capacitor && Capacitor.Plugins && Capacitor.Plugins.MusicControls) {
        Capacitor.Plugins.MusicControls.create({
            track: state.currentSurah.name,
            artist: 'الشيخ عبد الرحمن السديسي',
            album: 'Quran Audio',
            isPlaying: isPlaying,
            dismissable: true,
            hasPrev: true,
            hasNext: true,
            hasClose: true
        });
    }
}

function renderApp() {
    renderSurahList();
}

function normalizeArabic(text) {
    return text.replace(/[\u064B-\u065F\u0670]/g, '')
               .replace(/[أإآ]/g, 'ا')
               .replace(/ة/g, 'ه')
               .replace(/ى/g, 'ي');
}

function setupSearchEvents() {
    const searchInput = document.getElementById('search');
    const searchBtn = document.getElementById('search-btn');
    const tabSurah = document.getElementById('tab-surah');
    const tabAyah = document.getElementById('tab-ayah');
    let searchType = 'surah';

    const performSearch = () => {
        const query = searchInput.value;
        if (searchType === 'surah') renderSurahList(query, 'surah');
        else searchAyahs(query);
    };

    searchInput.addEventListener('input', performSearch);
    searchInput.addEventListener('keydown', (e) => { if (e.key === 'Enter') performSearch(); });
    searchBtn.addEventListener('click', performSearch);

    tabSurah.addEventListener('click', () => {
        tabSurah.classList.add('active');
        tabAyah.classList.remove('active');
        searchType = 'surah';
        performSearch();
    });

    tabAyah.addEventListener('click', () => {
        tabAyah.classList.add('active');
        tabSurah.classList.remove('active');
        searchType = 'ayah';
        performSearch();
    });
}

function renderSurahList(filter = '', type = 'surah') {
    const content = document.getElementById('content');
    const normalizedFilter = normalizeArabic(filter);

    let html = '';

    if (type === 'surah') {
        if (state.recentListens.length > 0 && filter === '') {
            const last = state.recentListens[0];
            html += `
                <div class="continue-listening-banner" data-surah="${last.surahNumber}" data-time="${last.currentTime}" data-ayah="${last.ayahNumber || 1}">
                    <strong>آخر استماع: ${last.arabicName}</strong><br>
                    <small>${formatTime(last.currentTime)} • آية ${last.ayahNumber || 1}</small>
                </div>
            `;
        }

        const filteredSurahs = state.surahs.filter(s => 
            normalizeArabic(s.name).includes(normalizedFilter) || 
            s.englishName.toLowerCase().includes(filter.toLowerCase())
        );

        html += '<div id="surah-list-results" class="surah-list">';
        html += filteredSurahs.map(s => `
            <div class="surah-card" data-surah="${s.number}">
                <span class="surah-num">${s.number}</span>
                <div>
                    <strong>${s.name}</strong><br>
                    <small>${s.englishName} • ${s.revelationType === 'Meccan' ? 'مكي' : 'مدني'}</small>
                </div>
            </div>
        `).join('');
        html += '</div>';
    } else {
        html += '<div id="ayah-results" class="surah-list"></div>';
    }

    content.innerHTML = html;

    // Delegate clicks for surah list and continue banner
    content.addEventListener('click', (e) => {
        const card = e.target.closest('.surah-card');
        const banner = e.target.closest('.continue-listening-banner');

        if (card) {
            if (card.dataset.surah) {
                openSurah(parseInt(card.dataset.surah));
            } else if (card.dataset.ayahInfo) {
                const { surahNumber, ayahNumber } = JSON.parse(card.dataset.ayahInfo);
                openSurah(surahNumber, { ayahNumber, autoPlay: true });
            }
        } else if (banner) {
            openSurah(parseInt(banner.dataset.surah), {
                startTime: parseFloat(banner.dataset.time),
                ayahNumber: parseInt(banner.dataset.ayah),
                autoPlay: true
            });
        }
    });
}

window.searchSurahs = (query) => renderSurahList(query, 'surah');

window.searchAyahs = async (query) => {
    if (!query) return;
    renderSurahList(query, 'ayah');
    const resultsContainer = document.getElementById('ayah-results');
    resultsContainer.innerHTML = '<p>جاري البحث...</p>';
    
    const res = await fetch(`${API_BASE}/search/${encodeURIComponent(query)}/all/quran-simple-clean`);
    const data = await res.json();
    
    if (data.data && data.data.matches) {
        resultsContainer.innerHTML = data.data.matches.map(m => `
            <div class="surah-card" data-ayah-info='${JSON.stringify({surahNumber: m.surah.number, ayahNumber: m.numberInSurah})}'>
                <div>
                    <strong>${m.surah.name} • آية ${m.numberInSurah}</strong><br>
                    <small>${m.text}</small>
                </div>
            </div>
        `).join('');
    } else {
        resultsContainer.innerHTML = '<p>لا توجد نتائج</p>';
    }
};

function updatePlayButton(isPlaying) {
    const playPauseBtn = document.getElementById('play-pause-btn');
    if (isPlaying) {
        playPauseBtn.innerHTML = '<svg viewBox="0 0 24 24" width="24" height="24" fill="currentColor"><path d="M6 19h4V5H6v14zm8-14v14h4V5h-4z"/></svg>';
    } else {
        playPauseBtn.innerHTML = '<svg viewBox="0 0 24 24" width="24" height="24" fill="currentColor"><path d="M8 5v14l11-7z"/></svg>';
    }
}

window.openSurah = async (num, { autoPlay = true, startTime = 0, ayahNumber = 1 } = {}) => {
    state.currentSurah = state.surahs.find(s => s.number === num);
    const audio = document.getElementById('audio');

    // Update UI Header
    document.querySelector('h1').textContent = state.currentSurah.name;

    // Update Recent Listens
    updateRecentListens(num, startTime, ayahNumber);

    // Media Session Setup
    if ('mediaSession' in navigator) {
        navigator.mediaSession.metadata = new MediaMetadata({
            title: state.currentSurah.name,
            artist: 'الشيخ عبد الرحمن السديسي',
            album: 'Quran Audio'
        });

        navigator.mediaSession.setActionHandler('play', () => audio.play());
        navigator.mediaSession.setActionHandler('pause', () => audio.pause());
        navigator.mediaSession.setActionHandler('previoustrack', () => {
            if (state.currentSurah.number > 1) openSurah(state.currentSurah.number - 1, { autoPlay: true, startTime: 0 });
        });
        navigator.mediaSession.setActionHandler('nexttrack', () => {
            if (state.currentSurah.number < 114) openSurah(state.currentSurah.number + 1, { autoPlay: true, startTime: 0 });
        });
        navigator.mediaSession.setActionHandler('seekbackward', () => { audio.currentTime -= 10; });
        navigator.mediaSession.setActionHandler('seekforward', () => { audio.currentTime += 10; });
    }

    audio.src = `https://server11.mp3quran.net/sds/${String(num).padStart(3, '0')}.mp3`;

    // Wait for metadata to set time and play
    let pendingSeek = startTime;
    audio.addEventListener('loadeddata', () => {
        if (pendingSeek > 0) {
            audio.currentTime = pendingSeek;
            pendingSeek = 0; // Reset
        }
        audio.playbackRate = state.playbackSpeed; // Ensure speed is applied
        if (autoPlay) audio.play().catch(e => console.error("Auto-play blocked", e));
    }, {once: true});

    // History
    history.pushState({ view: 'reader' }, '');

    // UI Updates
    document.getElementById('custom-player').classList.remove('hidden');
    document.getElementById('player-surah-name').textContent = state.currentSurah.name;

    // Render Reader
    await renderSurahReader(num, ayahNumber);

    // Scroll to ayah
    const ayahEl = document.querySelector(`[data-ayah="${ayahNumber}"]`);
    if(ayahEl) ayahEl.scrollIntoView({ block: 'center' });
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
    state.currentAyahs = ayahs; // Store to use for mapping

    document.getElementById('content').innerHTML = `
        <div class="reader-container" id="reader">
            ${ayahs.map(a => `<span class="ayah-item" data-ayah="${a.numberInSurah}" onclick="seekToAyah(${a.numberInSurah})">${a.text} (${a.numberInSurah})</span>`).join(' ')}
        </div>
    `;
}

function stripTashkeel(text) {
    return text.replace(/[\u064B-\u065F\u0670]/g, '');
}

window.seekToAyah = (num) => {
    const ayah = state.currentAyahs.find(a => a.numberInSurah === num);
    const audio = document.getElementById('audio');

    // Find estimated start time
    const mapEntry = state.ayahMap.find(m => m.ayahNumber === num);
    if(mapEntry) {
        audio.currentTime = mapEntry.start;
        audio.play();
    }
};

function setupAudioEvents() {
    const audio = document.getElementById('audio');
    const playPauseBtn = document.getElementById('play-pause-btn');
    const seekBar = document.getElementById('seek-bar');
    const timeDisplay = document.getElementById('player-time-display');
    const speedBtn = document.getElementById('speed-btn');

    // Popstate & Android Back
    const backToSurahs = () => {
        document.getElementById('custom-player').classList.add('hidden');
        document.querySelector('h1').textContent = 'القرآن الكريم';
        renderSurahList();
    };

    window.addEventListener('popstate', (event) => {
        if (event.state && event.state.view === 'reader') {
            // This is actually pushed when entering reader.
            // If we are here, we are leaving.
        }
        backToSurahs();
    });

    if (window.Capacitor && Capacitor.Plugins && Capacitor.Plugins.App) {
        Capacitor.Plugins.App.addListener('backButton', () => {
            // If player is visible, go back to list, else exit
            if (!document.getElementById('custom-player').classList.contains('hidden')) {
                backToSurahs();
            } else {
                Capacitor.Plugins.App.exitApp();
            }
        });
    }

    // Speed
    state.playbackSpeed = parseFloat(localStorage.getItem('playbackSpeed')) || 1.0;
    audio.playbackRate = state.playbackSpeed;
    speedBtn.textContent = `${state.playbackSpeed}x`;
    speedBtn.addEventListener('click', () => {
        const speeds = [1, 1.1, 1.2, 1.3, 0.8, 0.9];
        let index = speeds.indexOf(state.playbackSpeed);
        state.playbackSpeed = speeds[(index + 1) % speeds.length];
        audio.playbackRate = state.playbackSpeed;
        speedBtn.textContent = `${state.playbackSpeed}x`;
        localStorage.setItem('playbackSpeed', state.playbackSpeed);
    });

    audio.addEventListener('loadedmetadata', () => {
        audio.playbackRate = state.playbackSpeed;
        // Build ayah map
        const strippedTexts = state.currentAyahs.map(a => stripTashkeel(a.text));
        const totalTextLength = strippedTexts.reduce((sum, text) => sum + text.length, 0);

        // Fix: Add 2.5s intro offset, reserve final 1.0s
        const duration = Math.max(0, audio.duration - 3.5);
        let currentTime = 2.5; // Intro offset

        state.ayahMap = state.currentAyahs.map((a, i) => {
            const ayahDuration = totalTextLength > 0 ? (strippedTexts[i].length / totalTextLength) * duration : duration / state.currentAyahs.length;
            const entry = { ayahNumber: a.numberInSurah, start: currentTime, end: currentTime + ayahDuration };
            currentTime += ayahDuration;
            return entry;
        });
    });

    audio.addEventListener('ended', () => {
        if (state.repeatSurah) {
            audio.currentTime = 0;
            audio.play();
        } else if (state.autoPlayNext && state.currentSurah.number < 114) {
            openSurah(state.currentSurah.number + 1, { autoPlay: true, startTime: 0 });
        } else {
            updatePlayButton(false);
        }
    });

    playPauseBtn.addEventListener('click', () => {
        if (audio.paused) {
            audio.play();
        } else {
            audio.pause();
        }
    });

    audio.addEventListener('play', () => { updatePlayButton(true); updateMusicControls(true); });
    audio.addEventListener('playing', () => { updatePlayButton(true); updateMusicControls(true); });
    audio.addEventListener('pause', () => { updatePlayButton(false); updateMusicControls(false); });

    audio.addEventListener('timeupdate', () => {
        seekBar.value = (audio.currentTime / audio.duration) * 100 || 0;
        timeDisplay.textContent = `${formatTime(audio.currentTime)} / ${formatTime(audio.duration || 0)}`;

        // Highlight Ayah
        const activeEntry = state.ayahMap.find(m => audio.currentTime >= m.start && audio.currentTime < m.end);
        if (activeEntry) {
            document.querySelectorAll('.ayah-item').forEach(el => el.classList.remove('active-ayah'));
            const el = document.querySelector(`[data-ayah="${activeEntry.ayahNumber}"]`);
            if (el) {
                el.classList.add('active-ayah');
                el.scrollIntoView({ behavior: 'smooth', block: 'center' });
            }
        }

        // Update recent listen periodically
        if (Math.floor(audio.currentTime) % 3 === 0) {
            updateRecentListens(state.currentSurah.number, audio.currentTime, activeEntry ? activeEntry.ayahNumber : 1);
        }
    });

    seekBar.addEventListener('input', () => {
        audio.currentTime = (seekBar.value / 100) * audio.duration;
    });

    document.getElementById('prev-btn').addEventListener('click', () => {
        if (state.currentSurah.number > 1) openSurah(state.currentSurah.number - 1, { autoPlay: true, startTime: 0 });
    });
    document.getElementById('next-btn').addEventListener('click', () => {
        if (state.currentSurah.number < 114) openSurah(state.currentSurah.number + 1, { autoPlay: true, startTime: 0 });
    });
    document.getElementById('rewind-btn').addEventListener('click', () => { audio.currentTime -= 10; });
    document.getElementById('forward-btn').addEventListener('click', () => { audio.currentTime += 10; });

    document.getElementById('repeat-btn').addEventListener('click', (e) => {
        state.repeatSurah = !state.repeatSurah;
        e.currentTarget.classList.toggle('active');
    });

    // Remove sleep-btn listener
    // document.getElementById('sleep-btn').addEventListener('click', ...);

    document.getElementById('bookmark-btn').addEventListener('click', () => {
        const activeAyah = state.ayahMap.find(m => audio.currentTime >= m.start && audio.currentTime < m.end);
        const bookmark = {
            id: Date.now(), // Added ID for deletion
            surahNumber: state.currentSurah.number,
            arabicName: state.currentSurah.name,
            ayahNumber: activeAyah ? activeAyah.ayahNumber : 1,
            currentTime: audio.currentTime
        };
        state.bookmarks = [bookmark, ...state.bookmarks].slice(0, 4); // Keep 4 most recent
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
        <h3>آخر الاستماعات</h3>
        <div class="surah-list" id="recent-list">
        ${state.recentListens.length > 0 ? state.recentListens.map(item => `
            <div class="surah-card" data-surah="${item.surahNumber}" data-time="${item.currentTime}" data-ayah="${item.ayahNumber || 1}">
                <strong>${item.arabicName}</strong><br>
                <small>${formatTime(item.currentTime)} • آية ${item.ayahNumber || 1}</small>
            </div>
        `).join('') : '<p>لا توجد آخر استماعات</p>'}
        </div>
        <h3>المحفوظات</h3>
        <div class="surah-list" id="bookmarks-list">
        ${state.bookmarks.length > 0 ? state.bookmarks.map(item => `
            <div class="surah-card" data-surah="${item.surahNumber}" data-time="${item.currentTime}" data-ayah="${item.ayahNumber || 1}" data-id="${item.id}">
                <div style="display:flex; justify-content:space-between; width:100%;">
                    <div>
                        <strong>${item.arabicName}</strong><br>
                        <small>${formatTime(item.currentTime)} • آية ${item.ayahNumber || 1}</small>
                    </div>
                    <button class="delete-bookmark" data-id="${item.id}" style="background:none; border:none; color:red; cursor:pointer;">
                        <svg viewBox="0 0 24 24" width="20" height="20" fill="currentColor"><path d="M6 19c0 1.1.9 2 2 2h8c1.1 0 2-.9 2-2V7H6v12zM19 4h-3.5l-1-1h-5l-1 1H5v2h14V4z"/></svg>
                    </button>
                </div>
            </div>
        `).join('') : '<p>لا توجد محفوظات</p>'}
        </div>`;

    document.getElementById('content').addEventListener('click', (e) => {
        const deleteBtn = e.target.closest('.delete-bookmark');
        if (deleteBtn) {
            e.stopPropagation();
            const id = parseInt(deleteBtn.dataset.id);
            state.bookmarks = state.bookmarks.filter(b => b.id !== id);
            localStorage.setItem('quran_bookmarks', JSON.stringify(state.bookmarks));
            renderBookmarks(); // Re-render
            return;
        }

        const card = e.target.closest('.surah-card');
        if (card && (card.parentElement.id === 'recent-list' || card.parentElement.id === 'bookmarks-list')) {
            const surahNumber = parseInt(card.dataset.surah);
            const startTime = parseFloat(card.dataset.time) || 0;
            const ayahNumber = parseInt(card.dataset.ayah) || 1;
            openSurah(surahNumber, { startTime, ayahNumber, autoPlay: true });
        }
    });
}

function renderSettings() { document.getElementById('content').innerHTML = '<h2>الإعدادات</h2>'; }

init();
