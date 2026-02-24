// --- Configuration & Settings (V3) ---
const FEATURES = {
    water: { id: "water", name: "Водный Баланс (Жажда)", enabled: true },
    posture: { id: "posture", name: "Контроль Осанки", enabled: true },
    light: { id: "light", name: "Освещение (Защита Глаз)", enabled: true },
    eyeRest: { id: "eyeRest", name: "Отдых Глаз (20-20-20)", enabled: true },
    circadian: { id: "circadian", name: "Циркадные Ритмы (Ночь)", enabled: true },
    phoneMonitor: { id: "phoneMonitor", name: "Анти-Отвлечение (Телефон)", enabled: true },
    snack: { id: "snack", name: "Здоровый Перекус", enabled: true },
    reading: { id: "reading", name: "Чтение (Книги)", enabled: true },
    social: { id: "social", name: "Социализация (>1 чел)", enabled: true },
    sitting: { id: "sitting", name: "Долгое Сидение", enabled: true },

    // V3 New Features
    petTherapy: { id: "petTherapy", name: "Пет-Терапия (Кот/Пёс)", enabled: true },
    biophilia: { id: "biophilia", name: "Биофилия (Растения)", enabled: true },
    deepWork: { id: "deepWork", name: "Состояние Потока", enabled: true },
    messyDesk: { id: "messyDesk", name: "Чистота Стола", enabled: true },
    stretchRoulette: { id: "stretchRoulette", name: "Анимационная Разминка", enabled: true }
};

// --- State Variables ---
let score = 0;
let level = 1;
let waterConsumed = 0;
let dehydrationRisk = 0;
let isRunning = false;
let model = null;
let isAfk = false;
let afkTimerFrames = 0;

// Timers & Cooldowns
let lastWaterTime = Date.now();
let lastSportTime = Date.now();
let lastEyeStrainWarn = Date.now();
let lastLightWarn = 0;
let lastPostureWarn = 0;
let lastPhoneWarn = 0;
let lastSnackTime = 0;
let lastBookTime = 0;
let lastNightWarn = 0;
let lastSocialWarn = 0;
let lastStretchTime = Date.now();
let lastPetTime = 0;
let lastPlantTime = 0;
let lastMessyWarn = 0;

// Deep Work Flow Tracking
let deepWorkStart = Date.now();
let deepWorkMinutes = 0;

// Motion tracking memory
let prevFrameData = null;
let consecutiveMotionFrames = 0;

// DOM Elements
const video = document.getElementById('webcam');
const detectionCanvas = document.getElementById('detection-canvas');
const ctx = detectionCanvas.getContext('2d');
const motionCanvas = document.getElementById('motion-canvas');
const mCtx = motionCanvas.getContext('2d', { willReadFrequently: true });
const startBtn = document.getElementById('start-btn');
const logContainer = document.getElementById('ai-log');
const statusOverlay = document.getElementById('status-overlay');

// UI Init: Settings Modal
const settingsBtn = document.getElementById('settings-btn');
const settingsModal = document.getElementById('settings-modal');
const closeSettings = document.getElementById('close-settings');
const settingsContainer = document.getElementById('settings-container');

// UI Init: Stretch Modal
const stretchModal = document.getElementById('stretch-modal');
const stretchDoneBtn = document.getElementById('stretch-done');
const stretchSvg = document.getElementById('stretch-svg');

// Voice Init
let russianVoice = null;
const setVoice = () => {
    const voices = window.speechSynthesis.getVoices();
    russianVoice = voices.find(v => v.lang.includes('ru') || v.name.includes('Russian'));
};
window.speechSynthesis.onvoiceschanged = setVoice;
setVoice();

// --- Initialization Logic ---

function renderSettings() {
    settingsContainer.innerHTML = '';
    Object.values(FEATURES).forEach(feat => {
        const div = document.createElement('div');
        div.className = 'setting-item';
        div.innerHTML = `
            <span class="setting-label">${feat.name}</span>
            <label class="switch">
                <input type="checkbox" id="toggle-${feat.id}" ${feat.enabled ? 'checked' : ''}>
                <span class="slider"></span>
            </label>
        `;
        settingsContainer.appendChild(div);

        document.getElementById(`toggle-${feat.id}`).addEventListener('change', (e) => {
            FEATURES[feat.id].enabled = e.target.checked;
        });
    });
}
settingsBtn.addEventListener('click', () => { settingsModal.classList.remove('hidden'); renderSettings(); });
closeSettings.addEventListener('click', () => settingsModal.classList.add('hidden'));

// --- Core Core Functions ---

function addLog(message) {
    const p = document.createElement('p');
    p.className = 'log-msg';
    const time = new Date().toLocaleTimeString('ru-RU', { hour12: false });
    p.textContent = `[${time}] ${message}`;
    logContainer.appendChild(p);
    logContainer.scrollTop = logContainer.scrollHeight;
}

function speak(text) {
    if (!window.speechSynthesis) return;
    const utterance = new SpeechSynthesisUtterance(text);
    if (russianVoice) utterance.voice = russianVoice;
    else utterance.lang = 'ru-RU';
    utterance.pitch = 0.95;
    utterance.rate = 1.05;
    window.speechSynthesis.speak(utterance);
    addLog(`AI: ${text}`);
}

function triggerOverlayEvent(text, color, resetTime = 4000) {
    statusOverlay.textContent = text;
    statusOverlay.style.color = color;
    setTimeout(() => {
        if (statusOverlay.textContent === text) {
            statusOverlay.textContent = "АНАЛИЗ В РЕАЛЬНОМ ВРЕМЕНИ";
            statusOverlay.style.color = "var(--neon-blue)";
        }
    }, resetTime);
}

function calcLevel() {
    // XP to Level mapping: Lvl = sqrt(XP/50) + 1
    const newLevel = Math.floor(Math.sqrt(Math.max(0, score) / 50)) + 1;

    if (newLevel > level) {
        level = newLevel;
        speak(`Новый уровень достигнут. Текущий уровень ${level}. Эволюция продолжается.`);

        const svgLevelCode = document.querySelector('.level-indicator');
        svgLevelCode.classList.add('level-up-anim');
        setTimeout(() => svgLevelCode.classList.remove('level-up-anim'), 1000);
    }

    document.getElementById('level-display').textContent = level;

    // Rank logic
    let title = "NOVICE HACKER";
    if (level >= 3) title = "CODE RUNNER";
    if (level >= 7) title = "NEURAL NOMAD";
    if (level >= 12) title = "CYBER MONK";
    if (level >= 20) title = "SINGULARITY ENTITY";
    document.getElementById('rank-display').textContent = title;

    // Update SVG circumference mapping: 0 to 283
    const cycleXp = (level ** 2) * 50 - ((level - 1) ** 2) * 50;
    let xpIntoLevel = score - ((level - 1) ** 2) * 50;
    if (xpIntoLevel < 0) xpIntoLevel = 0;

    let progressPct = xpIntoLevel / cycleXp;
    if (progressPct > 1) progressPct = 1;

    const ring = document.getElementById('xp-ring');
    const offset = 283 - (progressPct * 283);
    ring.style.strokeDashoffset = offset;
}

function addScore(pts, reasonText, color = "var(--neon-green)") {
    score += pts;
    document.getElementById('score-display').textContent = score;
    triggerOverlayEvent(`${reasonText}: ${pts > 0 ? '+' : ''}${pts} XP`, color);
    calcLevel();
}

function updateStats() {
    const now = Date.now();

    // Deep Work Logic
    if (FEATURES.deepWork.enabled) {
        if (!isAfk) {
            deepWorkMinutes = Math.floor((now - deepWorkStart) / 60000);
            document.getElementById('deepwork-display').textContent = `${deepWorkMinutes} МИН`;

            // Reached 25 mins Focus?
            if (deepWorkMinutes > 0 && deepWorkMinutes % 25 === 0 && now - deepWorkStart < (deepWorkMinutes + 1) * 60000) {
                addScore(100, "СОСТОЯНИЕ ПОТОКА", "var(--neon-blue)");
                speak("Глубокая концентрация 25 минут. Выдаю нейро-бонус.");
                // prevent immediate re-trigger inside loop
                deepWorkStart += 60000;
            }
        }
    }

    if (!isAfk && FEATURES.water.enabled) {
        const timeSinceWater = now - lastWaterTime;
        dehydrationRisk = Math.min((timeSinceWater / 120000) * 100, 100); // 2min check
        document.getElementById('dehydration-bar').style.width = `${dehydrationRisk}%`;

        if (dehydrationRisk >= 100 && !video._dehydrationWarned) {
            video._dehydrationWarned = true;
            statusOverlay.textContent = "ВНИМАНИЕ: ЖАЖДА";
            statusOverlay.style.color = "var(--neon-red)";
            speak("Критический уровень! Риск обезвоживания, попейте воды.");
        }
    }

    if (!isAfk && FEATURES.circadian.enabled) {
        const hour = new Date().getHours();
        if ((hour >= 23 || hour < 6) && now - lastNightWarn > 30 * 60000) {
            lastNightWarn = now;
            speak("Работа в ночное время нарушает циркадные ритмы. Рекомендую отдых.");
        }
    }

    if (FEATURES.sitting.enabled && now - lastSportTime > 45 * 60000) {
        lastSportTime = now;
        speak("Вы сидите слишком долго. Разминка необходима для кровообращения.");
    }

    if (!isAfk && FEATURES.eyeRest.enabled && now - lastEyeStrainWarn > 20 * 60000) {
        lastEyeStrainWarn = now;
        speak("Правило 20-20-20. Посмотрите вдаль на 20 секунд для расслабления глаз.");
    }

    // Stretch Roulette
    if (FEATURES.stretchRoulette.enabled && now - lastStretchTime > 30 * 60000 && !isAfk) {
        lastStretchTime = now;
        speak("Анимационная разминка. Повторяйте за голограммой.");
        stretchModal.classList.remove('hidden');
        stretchSvg.classList.add('stretch-active');
    }
}

stretchDoneBtn.addEventListener('click', () => {
    stretchModal.classList.add('hidden');
    stretchSvg.classList.remove('stretch-active');
    addScore(50, "РАЗМИНКА ВЫПОЛНЕНА");
});

// --- Hardware & Analysis ---

async function initCamera() {
    try {
        const stream = await navigator.mediaDevices.getUserMedia({
            video: { facingMode: 'user', width: 640, height: 480 },
            audio: false
        });
        video.srcObject = stream;
        return new Promise((resolve) => {
            video.onloadedmetadata = () => {
                video.play();
                detectionCanvas.width = video.videoWidth;
                detectionCanvas.height = video.videoHeight;
                motionCanvas.width = 64;
                motionCanvas.height = 48;
                resolve();
            };
        });
    } catch (err) {
        addLog("Ошибка: Невозможно получить доступ к камере.");
        throw err;
    }
}

async function loadAI() {
    statusOverlay.textContent = "ЗАГРУЗКА ИИ...";
    model = await cocoSsd.load();
    addLog("Нейросеть загружена. Система V3 готова.");
    statusOverlay.textContent = "РАЗМИНКА ИИ";
}

function analyzeMotionAndLight() {
    mCtx.drawImage(video, 0, 0, motionCanvas.width, motionCanvas.height);
    const frameData = mCtx.getImageData(0, 0, motionCanvas.width, motionCanvas.height).data;
    const now = Date.now();
    let totalBrightness = 0;

    if (prevFrameData) {
        let diff = 0;
        for (let i = 0; i < frameData.length; i += 4) {
            const r = frameData[i], g = frameData[i + 1], b = frameData[i + 2];
            totalBrightness += (r + g + b) / 3;
            if (i % 8 === 0) {
                diff += Math.abs(r - prevFrameData[i]) + Math.abs(g - prevFrameData[i + 1]) + Math.abs(b - prevFrameData[i + 2]);
            }
        }

        if (FEATURES.light.enabled) {
            const avgBrightness = totalBrightness / (motionCanvas.width * motionCanvas.height);
            const lightDisplay = document.getElementById('light-display');
            if (avgBrightness < 35) {
                lightDisplay.textContent = "КРИТИЧЕСКИ НИЗКОЕ";
                lightDisplay.style.color = "var(--neon-red)";
                if (!isAfk && now - lastLightWarn > 5 * 60000) {
                    lastLightWarn = now;
                    speak("Слишком темно. Включите свет для защиты глаз от напряжения.");
                }
            } else {
                lightDisplay.textContent = "НОРМАЛЬНОЕ";
                lightDisplay.style.color = "var(--neon-green)";
            }
        }

        const diffScore = diff / ((motionCanvas.width * motionCanvas.height) / 2);
        if (diffScore > 35) { consecutiveMotionFrames++; }
        else { consecutiveMotionFrames = Math.max(0, consecutiveMotionFrames - 1); }

        if (consecutiveMotionFrames > 30 && now - lastSportTime > 20000 && !isAfk) {
            lastSportTime = now;
            addScore(50, "СПОРТ КЭШБЕК");
            consecutiveMotionFrames = 0;
            speak("Отличная физическая активность. Кровообращение улучшено.");
        }
    }
    prevFrameData = frameData;
}

let isDetecting = false;
async function analyzeObjects() {
    if (!model || isDetecting) return;
    isDetecting = true;
    try {
        const predictions = await model.detect(video);
        ctx.clearRect(0, 0, detectionCanvas.width, detectionCanvas.height);

        let foundWater = false, foundPerson = 0, maxPersonArea = 0, foundPhone = false;
        let foundSnack = false, foundBook = false, cupsBottlesBoxes = 0;
        let foundPet = false, foundPlant = false;

        predictions.forEach(p => {
            if (p.score < 0.5) return;

            ctx.beginPath();
            ctx.rect(...p.bbox);
            ctx.lineWidth = 2;
            ctx.strokeStyle = '#0088ff';

            if (p.class === 'person') ctx.strokeStyle = 'rgba(255,51,102,0.8)';
            if (['bottle', 'cup', 'apple', 'banana', 'orange', 'broccoli', 'carrot', 'potted plant'].includes(p.class)) ctx.strokeStyle = '#00ffaa';
            if (['cat', 'dog'].includes(p.class)) ctx.strokeStyle = '#cc00ff';

            ctx.stroke();
            ctx.fillStyle = 'rgba(0,0,0,0.6)';
            ctx.fillRect(p.bbox[0], p.bbox[1] - 20, p.bbox[2], 20);
            ctx.fillStyle = ctx.strokeStyle;
            ctx.font = '16px "Rajdhani"';
            ctx.fillText(`${p.class} (${Math.round(p.score * 100)}%)`, p.bbox[0] + 4, p.bbox[1] - 4);

            // Mapping logic
            if (p.class === 'bottle' || p.class === 'cup') { foundWater = true; cupsBottlesBoxes++; }
            if (p.class === 'bowl') cupsBottlesBoxes++;
            if (p.class === 'cell phone') foundPhone = true;
            if (p.class === 'book') foundBook = true;
            if (['apple', 'banana', 'orange', 'broccoli', 'carrot'].includes(p.class)) foundSnack = true;
            if (['cat', 'dog'].includes(p.class)) foundPet = true;
            if (p.class === 'potted plant') foundPlant = true;

            if (p.class === 'person') {
                foundPerson++;
                const pArea = (p.bbox[2] * p.bbox[3]) / (detectionCanvas.width * detectionCanvas.height);
                if (pArea > maxPersonArea) maxPersonArea = pArea;
            }
        });

        const now = Date.now();

        // 1. Presence (AFK)
        if (foundPerson === 0) {
            afkTimerFrames++;
            if (afkTimerFrames > 15) {
                isAfk = true;
                deepWorkStart = now; // reset focus
            }
        } else {
            if (isAfk) {
                isAfk = false;
                lastWaterTime = now; lastEyeStrainWarn = now; lastSportTime = now; deepWorkStart = now;
                speak("С возвращением. Биометрия активна.");
            }
            afkTimerFrames = 0;
        }

        if (isAfk) return;

        // 2. Posture
        if (FEATURES.posture.enabled) {
            const postureDisplay = document.getElementById('posture-display');
            if (maxPersonArea > 0.45) {
                postureDisplay.textContent = "ОПАСНО ВОЗЛЕ ЭКРАНА";
                postureDisplay.style.color = "var(--neon-red)";
                if (now - lastPostureWarn > 60000) {
                    lastPostureWarn = now;
                    speak("Слишком близко к экрану. Берегите осанку.");
                }
            } else if (foundPerson > 0) {
                postureDisplay.textContent = "ОПТИМАЛЬНО";
                postureDisplay.style.color = "var(--neon-green)";
            }
        }

        // 3. Phone Distraction
        if (FEATURES.phoneMonitor.enabled && foundPhone && now - lastPhoneWarn > 60000) {
            lastPhoneWarn = now;
            addScore(-5, "ОТВЛЕЧЕНИЕ НА ТЕЛЕФОН", "var(--neon-red)");
            deepWorkStart = now; // Reset focus timer
            speak("Концентрация нарушена. Пожалуйста, отложите телефон.");
        }

        // 4. Healthy Snacks
        if (FEATURES.snack.enabled && foundSnack && now - lastSnackTime > 60000) {
            lastSnackTime = now;
            addScore(20, "ЗДОРОВОЕ ПИТАНИЕ");
            speak("Витаминизация подтверждена. Хороший выбор.");
        }

        // 5. Reading Book
        if (FEATURES.reading.enabled && foundBook && now - lastBookTime > 60000) {
            lastBookTime = now;
            addScore(30, "ПОЗНАНИЕ И КНИГИ");
            speak("Чтение развивает нейронные сети. Интеллект повышен.");
        }

        // 6. Social 
        if (FEATURES.social.enabled && foundPerson > 1 && now - lastSocialWarn > 120000) {
            lastSocialWarn = now;
            speak("Социальное взаимодействие. Понижение кортизола подтверждено.");
        }

        // 7. Water
        if (FEATURES.water.enabled && foundWater && now - lastWaterTime > 15000) {
            lastWaterTime = now;
            video._dehydrationWarned = false;
            waterConsumed += 150;
            document.getElementById('water-display').textContent = `${waterConsumed} МЛ`;
            addScore(10, "ВОДНЫЙ БАЛАНС", "var(--neon-blue)");
            speak("Водно-солевой баланс восстановлен.");
        }

        // --- V3 SCENARIOS ---

        // 8. Pet Therapy
        if (FEATURES.petTherapy.enabled && foundPet && now - lastPetTime > 60000) {
            lastPetTime = now;
            addScore(15, "ПЕТ-ТЕРАПИЯ", "#cc00ff");
            speak("Обнаружен питомец. Уровень стресса человека снижен.");
        }

        // 9. Biophilia (Plants)
        if (FEATURES.biophilia.enabled && foundPlant && now - lastPlantTime > 120000) {
            lastPlantTime = now;
            addScore(10, "БИОФИЛИЯ", "var(--neon-green)");
            speak("Зафиксировано растение. Качество воздуха и эстетика улучшены.");
        }

        // 10. Messy Desk
        if (FEATURES.messyDesk.enabled && cupsBottlesBoxes >= 4 && now - lastMessyWarn > 60000) {
            lastMessyWarn = now;
            addScore(-10, "БЕСПОРЯДОК НА СТОЛЕ", "var(--neon-red)");
            speak("Слишком много лишней посуды в кадре. Очистите пространство для повышения чистоты разума.");
        }

    } finally {
        isDetecting = false;
    }
}

async function gameLoop() {
    if (!isRunning) return;
    analyzeMotionAndLight();
    await analyzeObjects();
    requestAnimationFrame(gameLoop);
}

setInterval(() => {
    if (isRunning) updateStats();
}, 1000);

startBtn.addEventListener('click', async () => {
    if (isRunning) return;

    speak("Инициализация полной платформы биохакинга.");
    addLog("Запуск модулей V3...");

    startBtn.textContent = "ЗАПУСК...";
    startBtn.disabled = true;

    try {
        await initCamera();
        addLog("Камера успешно подключена.");
        await loadAI();

        isRunning = true;
        startBtn.style.display = 'none';

        const now = Date.now();
        lastWaterTime = now; lastSportTime = now; lastEyeStrainWarn = now; deepWorkStart = now; lastStretchTime = now;

        triggerOverlayEvent("АНАЛИЗ АКТИВЕН", "var(--neon-blue)");
        gameLoop();

    } catch (err) {
        startBtn.textContent = "СБОЙ ИНИЦИАЛИЗАЦИИ";
        speak("Критическая ошибка доступа к аппаратным ресурсам.");
    }
});
