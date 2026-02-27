const User = require('../models/User');
const twilio = require('twilio');

// Initialize Twilio client if keys are present
const accountSid = process.env.TWILIO_ACCOUNT_SID;
const authToken = process.env.TWILIO_AUTH_TOKEN;
const twilioPhone = process.env.TWILIO_PHONE_NUMBER;
let twilioClient = null;

if (accountSid && authToken && twilioPhone) {
    try {
        twilioClient = twilio(accountSid, authToken);
        console.log("🟢 Twilio SMS Client Initialized Successfully!");
    } catch (e) {
        console.warn("⚠️ Twilio Init Failed:", e);
    }
} else {
    console.log("⚠️ Twilio Credentials missing in .env. OTPs will be printed to terminal only.");
}

// Helper to generate a random 4 digit OTP
const generateOTP = () => Math.floor(1000 + Math.random() * 9000).toString();

// Function to send OTP via SMS (falls back to console if Twilio isn't fully set up)
async function sendOTP(phone, otp) {
    const messageBody = `Your Krishi Mitra Login OTP is: ${otp}. Do not share this with anyone.`;

    if (twilioClient) {
        try {
            // Ensure phone has country code. For India, prepend +91 if length is 10.
            let formattedPhone = phone;
            if (phone.length === 10) formattedPhone = `+91${phone}`;

            await twilioClient.messages.create({
                body: messageBody,
                from: twilioPhone,
                to: formattedPhone
            });
            console.log(`\n\n=== ✉️ SMS SENT VIA TWILIO TO ${formattedPhone}: ${otp} ===\n\n`);
        } catch (err) {
            console.error("\n\n❌ Twilio SMS Delivery Failed:", err.message);
            // Fallback
            console.log(`\n\n=== 📱 FALLBACK OTP FOR ${phone}: ${otp} ===\n\n`);
        }
    } else {
        // Development fallback
        console.log(`\n\n=== 📱 OTP FOR ${phone}: ${otp} ===\n\n`);
    }
}

exports.getLogin = (req, res) => {
    res.render('pages/login', {
        title: res.__('login_btn') + ' - Krishi Mitra',
        step: 1, // Step 1 is entering phone, Step 2 is entering OTP
        voice_instruction: res.__('login_instruction_step1')
    });
};

exports.getSignup = (req, res) => {
    res.render('pages/signup', {
        title: res.__('register_title') + ' - Krishi Mitra',
        step: 1,
        voice_instruction: res.__('signup_instruction_step1')
    });
};

exports.postSignup = async (req, res) => {
    const { phone, otp, step } = req.body;
    let error;

    if (step === '1') {
        if (!phone || phone.length < 10) {
            return res.render('pages/signup', { error: 'Please enter a valid phone number', phone, step: 1, title: res.__('register_title'), voice_instruction: res.__('signup_instruction_step1') });
        }

        try {
            let user = await User.findOne({ phone });
            if (user) {
                return res.render('pages/signup', { error: 'Phone number already registered. Please Login.', phone, step: 1, title: res.__('register_title'), voice_instruction: res.__('signup_instruction_step1') });
            }

            const generatedOtp = generateOTP();

            // Send Real SMS
            await sendOTP(phone, generatedOtp);

            // Store temporarily in session
            req.session.tempAuth = { phone, otp: generatedOtp };

            return res.render('pages/signup', {
                success: `OTP sent successfully.`,
                phone,
                step: 2,
                title: res.__('verify_register'),
                voice_instruction: res.__('signup_instruction_step2')
            });

        } catch (err) {
            console.error(err);
            return res.render('pages/signup', { error: 'Server error.', phone, step: 1, title: res.__('register_title'), voice_instruction: res.__('signup_instruction_step1') });
        }
    }

    if (step === '2') {
        if (!req.session.tempAuth || req.session.tempAuth.phone !== phone) {
            return res.render('pages/signup', { error: 'Session expired. Please try again.', phone, step: 1, title: res.__('register_title'), voice_instruction: res.__('signup_instruction_step1') });
        }

        if (otp !== req.session.tempAuth.otp) {
            return res.render('pages/signup', { error: 'Incorrect OTP', phone, step: 2, title: res.__('verify_register'), voice_instruction: res.__('signup_instruction_step2') });
        }

        try {
            const newUser = new User({ phone });
            await newUser.save();

            delete req.session.tempAuth;
            req.session.user = { id: newUser._id, phone: newUser.phone };

            return res.redirect('/dashboard');
        } catch (err) {
            console.error(err);
            return res.render('pages/signup', { error: 'Server error.', phone, step: 1, title: res.__('register_title') });
        }
    }
};

exports.postLogin = async (req, res) => {
    const { phone, otp, step } = req.body;

    if (step === '1') {
        if (!phone) {
            return res.render('pages/login', { error: 'Please enter a phone number', phone, step: 1, title: res.__('login_btn'), voice_instruction: res.__('login_instruction_step1') });
        }

        try {
            const user = await User.findOne({ phone });
            if (!user) {
                return res.render('pages/login', { error: 'Number not found. Please register.', phone, step: 1, title: res.__('login_btn'), voice_instruction: res.__('login_instruction_step1') });
            }

            const generatedOtp = generateOTP();

            user.otp = generatedOtp;
            user.otpExpires = Date.now() + 10 * 60 * 1000; // 10 minutes
            await user.save();

            // Send Real SMS
            await sendOTP(phone, generatedOtp);

            return res.render('pages/login', {
                success: `OTP sent successfully.`,
                phone,
                step: 2,
                title: res.__('verify_login'),
                voice_instruction: res.__('login_instruction_step2')
            });

        } catch (err) {
            console.error(err);
            return res.render('pages/login', { error: 'Server error.', phone, step: 1, title: res.__('login_btn'), voice_instruction: res.__('login_instruction_step1') });
        }
    }

    if (step === '2') {
        try {
            const user = await User.findOne({
                phone,
                otpExpires: { $gt: Date.now() } // Ensure OTP not expired
            });

            if (!user) {
                return res.render('pages/login', { error: 'OTP expired or invalid number. Try again.', phone, step: 1, title: res.__('login_btn'), voice_instruction: res.__('login_instruction_step1') });
            }

            if (user.otp !== otp) {
                return res.render('pages/login', { error: 'Incorrect OTP', phone, step: 2, title: res.__('verify_login'), voice_instruction: res.__('login_instruction_step2') });
            }

            // Valid OTP
            user.otp = undefined;
            user.otpExpires = undefined;
            await user.save();

            req.session.user = { id: user._id, phone: user.phone };
            res.redirect('/dashboard');

        } catch (err) {
            console.error(err);
            return res.render('pages/login', { error: 'Server error.', phone, step: 1, title: res.__('login_btn') });
        }
    }
};

exports.logout = (req, res) => {
    req.session.destroy(err => {
        if (err) console.error('Error on session destroy', err);
        res.clearCookie('lang');
        res.redirect('/');
    });
};
