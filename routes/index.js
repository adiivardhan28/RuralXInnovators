const express = require('express');
const router = express.Router();
const { ensureAuthenticated } = require('../middleware/auth');
const googleTTS = require('google-tts-api');
const https = require('https');

const { Orca } = require('@picovoice/orca-node');
const { WaveFile } = require('wavefile');
const axios = require('axios');

let orcaEngine = null;

function initOrca() {
    if (!orcaEngine && process.env.ORCA_API_KEY && process.env.ORCA_MODEL_PATH) {
        try {
            orcaEngine = new Orca(process.env.ORCA_API_KEY, { modelPath: process.env.ORCA_MODEL_PATH });
            console.log("Picovoice Orca Initialized Successfully.");
        } catch (e) {
            console.error("Failed to init Orca Engine:", e.message);
        }
    }
}

// Indic F5 TTS helper function
async function getIndicF5Audio(text, lang) {
    if (!process.env.INDIC_F5_API_URL) {
        throw new Error("Indic F5 API URL Missing");
    }

    // Attempting to select Female voice by sending a female reference context if your API supports it.
    // We send a generic POST request according to standard python TTS server integrations.
    const reqBody = {
        text: text,
        language: lang === 'te' ? 'Telugu' : lang === 'hi' ? 'Hindi' : 'English',
        gender: "female", // Assuming basic FastAPI implementations support hints
        // "reference_audio": "Optional based on your python backend"
    };

    const headers = {
        'Content-Type': 'application/json'
    };

    if (process.env.INDIC_F5_API_KEY) {
        headers['Authorization'] = `Bearer ${process.env.INDIC_F5_API_KEY}`;
    }

    // Expecting the python server to return the raw WAV binary or base64.
    // If it returns binary (common for FastAPI Response(media_type="audio/wav")):
    const response = await axios.post(process.env.INDIC_F5_API_URL, reqBody, {
        headers,
        responseType: 'arraybuffer'
    });

    return Buffer.from(response.data);
}

// TTS Audio Endpoint 
router.get('/api/tts', async (req, res) => {
    const { text, lang } = req.query;

    if (!text || !lang) {
        return res.status(400).send('Missing text or lang query params');
    }

    try {
        if (lang === 'en') {
            // ENGLISH - Route to Picovoice Orca local engine
            if (!process.env.ORCA_API_KEY || !process.env.ORCA_MODEL_PATH) {
                console.warn("Orca credentials missing. Please set ORCA_API_KEY and ORCA_MODEL_PATH.");
                return res.status(500).send('Orca local TTS not configured.');
            }

            initOrca();
            if (!orcaEngine) return res.status(500).send("Orca Init Failed.");

            const pcmData = orcaEngine.synthesize(text);

            // Encode raw PCM (Int16Array) into WAV format
            const wav = new WaveFile();
            wav.fromScratch(1, orcaEngine.sampleRate, '16', pcmData);
            const wavBuffer = wav.toBuffer();

            res.setHeader('Content-Type', 'audio/wav');
            res.setHeader('Content-Length', wavBuffer.length);
            return res.send(wavBuffer);

        } else {
            // REGIONAL - Route to AI4Bharat (Indic F5) API
            const audioBuffer = await getIndicF5Audio(text, lang);

            res.setHeader('Content-Type', 'audio/wav');
            res.setHeader('Content-Length', audioBuffer.length);
            return res.send(audioBuffer);
        }

    } catch (err) {
        console.error("Hybrid TTS Error:", err.message);
        if (err.response) {
            console.error("API response details:", JSON.stringify(err.response.data));
        }
        res.status(500).send('Failed to generate TTS');
    }
});

// Explicit Change Language Route - Clears cookie to break out of the redirect loop
router.get('/change-language', (req, res) => {
    res.clearCookie('lang');
    res.redirect('/');
});

// Language Splash Screen Route
router.get('/', (req, res) => {
    if (req.session.user) {
        return res.redirect('/dashboard');
    }

    if (req.cookies.lang) {
        return res.redirect('/auth/login');
    }

    res.render('pages/language', {
        title: 'Select Language - Krishi Mitra',
        layout: false
    });
});

// Set Language Action Route
router.get('/lang/:locale', (req, res) => {
    const locale = req.params.locale;
    // Removed httpOnly so client-side TTS Engine can read the selected language
    res.cookie('lang', locale, { maxAge: 900000, httpOnly: false });
    res.redirect('/auth/login');
});


// Home page / Dashboard
router.get('/dashboard', ensureAuthenticated, (req, res) => {
    res.render('pages/index', {
        title: res.__('dashboard_welcome') + ' - Krishi Mitra',
        user: req.session.user
    });
});

module.exports = router;
