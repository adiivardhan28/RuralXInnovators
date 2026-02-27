// Main Client-Side JavaScript for Krishi Mitra
document.addEventListener('DOMContentLoaded', () => {
    // Auto-dismiss toasts after 5 seconds
    const toasts = document.querySelectorAll('.toast');
    toasts.forEach(toast => {
        setTimeout(() => {
            if (toast) {
                toast.style.opacity = '0';
                toast.style.transition = 'opacity 0.5s ease';
                setTimeout(() => toast.remove(), 500);
            }
        }, 5000);
    });

    // Multilingual High-Quality Text-to-Speech Init
    initHQTextToSpeech();
});

let currentAudio = null;

function initHQTextToSpeech() {
    // Get current language from cookie or default to en
    const langCookie = document.cookie.split('; ').find(row => row.startsWith('lang='));
    const ttsLang = langCookie ? langCookie.split('=')[1] : 'en';

    // FAB Voice button specific attachment
    // The user will tap this to hear the main instruction on the page, instead of being 
    // force-fed audio unconditionally on exactly every load and every click.
    const fabBtn = document.querySelector('.fab-voice');
    if (fabBtn) {
        fabBtn.addEventListener('click', () => {
            // Priority 1: Read any specific speech text given to the fab
            let textToSpeak = fabBtn.getAttribute('data-speak-text');

            // Priority 2: If none, read the Toast (success/error state)
            const toast = document.querySelector('.toast')?.innerText;
            if (!textToSpeak && toast) {
                textToSpeak = toast;
            }

            // Priority 3: Read the main page heading
            const title = document.querySelector('h1')?.innerText || document.querySelector('.section-title')?.innerText;
            if (!textToSpeak && title) {
                textToSpeak = title;
            }

            // Fallback
            if (!textToSpeak) {
                textToSpeak = ttsLang === 'hi' ? 'मैं कैसे मदद कर सकता हूँ?' :
                    ttsLang === 'te' ? 'నేను ఎలా సహాయం చేయగలను?' :
                        'How can I help you?';
            }

            playHighQualityTTS(textToSpeak, ttsLang);
        });
    }

    // Explicit Targeted Speakable Elements (Attach to clicking labels instead of input focuses)
    const speakableLabels = document.querySelectorAll('label, .speakable');
    speakableLabels.forEach(el => {
        el.addEventListener('click', (e) => {
            const textToSpeak = el.innerText || el.getAttribute('aria-label');
            if (textToSpeak && textToSpeak.trim() !== "") {
                playHighQualityTTS(textToSpeak, ttsLang);
            }
        });
    });

    // Personalized Insights - Auto-speak when focusing on important inputs like Phone or OTP
    const insightInputs = document.querySelectorAll('input[data-insight]');
    insightInputs.forEach(input => {
        input.addEventListener('focus', () => {
            const insightText = input.getAttribute('data-insight');
            if (insightText) {
                playHighQualityTTS(insightText, ttsLang);
            }
        });
    });
}

// Use the high-quality backend OpenAI TTS endpoint
function playHighQualityTTS(text, lang) {
    if (!text) return;

    const fab = document.querySelector('.fab-voice');

    // Stop any current reading by pausing the existing audio element if it exists
    if (currentAudio) {
        currentAudio.pause();
        currentAudio.currentTime = 0;
    }

    if (fab) fab.classList.add('speaking');

    // Make request to backend TTS
    const url = `/api/tts?text=${encodeURIComponent(text)}&lang=${encodeURIComponent(lang)}`;

    currentAudio = new Audio(url);

    // Handle playback events
    currentAudio.onended = () => {
        if (fab) fab.classList.remove('speaking');
    };

    currentAudio.onerror = (e) => {
        console.warn("TTS Audio stream error. Please check backend logs. You might need an OpenAI API Key.", e);
        if (fab) fab.classList.remove('speaking');
    };

    currentAudio.play().catch(e => {
        console.warn("Audio play blocked by browser. User must interact with the document first.", e);
        if (fab) fab.classList.remove('speaking');
    });
}
