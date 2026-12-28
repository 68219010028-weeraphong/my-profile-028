/* ==============================================================================
- JavaScript สำหรับ Personal Portfolio Card - วีรพงศ์ อินทร์เชื้อ (เจมส์)
- รวม 3 ฟีเจอร์ Interactive ยุคใหม่:
- 1. 3D Card Tilt & Glare Effect (มิติการเอียงตามองศาเมาส์ + แสงสะท้อน)
- 2. Dynamic Greeting & Floating Particles (ทักทายไดนามิก + ละอองดาว)
- 3. One-Click Copy & Toast Notification (คลิกเพื่อคัดลอกรหัสประจำตัว)
- ============================================================================== */

document.addEventListener("DOMContentLoaded", () => {
    // ---------------------------------------------------------------------------
    // 1. ฟังก์ชันทักทายตามช่วงเวลาจริง (Time-based Greeting on Load)
    // ---------------------------------------------------------------------------
    const greetingText = document.getElementById("greeting-text");
    const greetBtn = document.getElementById("greet-btn");

    const getTimeGreeting = () => {
        const hour = new Date().getHours();
        if (hour >= 5 && hour < 12) {
            return "อรุณสวัสดิ์ยามเช้าครับ! ยินดีต้อนรับสู่เว็บของผม ☀️";
        } else if (hour >= 12 && hour < 17) {
            return "สวัสดีตอนบ่ายครับ! ขอให้เป็นวันที่ราบรื่นนะครับ 🌤️";
        } else if (hour >= 17 && hour < 21) {
            return "สวัสดีตอนเย็นครับ! พักผ่อนเติมพลังกันนะครับ 🌆";
        } else {
            return "สวัสดีรอบดึกครับ! ขอบคุณที่แวะมาทักทายกันนะ 🌙";
        }
    };

    if (greetingText) {
        greetingText.textContent = getTimeGreeting();
    }

    const greetingsList = [
        { text: "สวัสดีครับ! ยินดีที่ได้รู้จักนะ 😊", color: "#16a34a" },
        { text: "ขอบคุณที่แวะมาชมโปรไฟล์ของเจมส์นะครับ ✨", color: "#0284c7" },
        { text: "กำลังมุ่งมั่นเรียนรู้และพัฒนาทักษะ Web Dev ครับ 💻✨", color: "#2563eb" },
        { text: "คติประจำใจช่วยผลักดันให้ก้าวไปข้างหน้าเสมอ 🌟", color: "#d97706" },
        { text: "ยินดีรับฟังคำแนะนำและโอกาสใหม่ๆ เสมอครับ 🚀", color: "#7c3aed" },
        { text: "ขอให้วันนี้เป็นวันที่สดใสและมีความสุขนะครับ 🌈", color: "#059669" },
    ];

    let currentGreetingIndex = 0;

    // ---------------------------------------------------------------------------
    // 2. ระบบ Particles & Floating Emojis (ละอองดาว)
    // ---------------------------------------------------------------------------
    const particleContainer = document.getElementById("particle-container");
    const emojis = ["🚀", "✨", "🎉", "💙", "💻", "⭐"];

    const spawnParticles = (buttonElement) => {
        if (!particleContainer) return;
        const rect = buttonElement.getBoundingClientRect();
        const centerX = rect.left + rect.width / 2;
        const centerY = rect.top + rect.height / 2;

        const particleCount = 7;

        for (let i = 0; i < particleCount; i++) {
            const particle = document.createElement("span");
            particle.classList.add("particle");

            const randomEmoji = emojis[Math.floor(Math.random() * emojis.length)];
            particle.textContent = randomEmoji;

            const xShift = (Math.random() - 0.5) * 160 + "px";
            const rotation = (Math.random() - 0.5) * 720 + "deg";

            particle.style.left = `${centerX}px`;
            particle.style.top = `${centerY}px`;
            particle.style.setProperty("--x-shift", xShift);
            particle.style.setProperty("--rot", rotation);

            particleContainer.appendChild(particle);

            setTimeout(() => {
                particle.remove();
            }, 1200);
        }
    };

    if (greetBtn && greetingText) {
        greetBtn.addEventListener("click", () => {
            greetingText.classList.add("text-fade");

            setTimeout(() => {
                const nextGreeting = greetingsList[currentGreetingIndex];
                greetingText.textContent = nextGreeting.text;
                greetingText.style.color = nextGreeting.color;
                greetingText.classList.remove("text-fade");

                currentGreetingIndex = (currentGreetingIndex + 1) % greetingsList.length;
            }, 200);

            spawnParticles(greetBtn);
        });
    }

    // ---------------------------------------------------------------------------
    // 3. ระบบ 3D Tilt Effect & Glare (เอียงการ์ดตามตำแหน่งเมาส์บน Desktop)
    // ---------------------------------------------------------------------------
    const card = document.getElementById("profile-card");
    const glare = document.getElementById("card-glare");
    const isTouchDevice = "ontouchstart" in window || navigator.maxTouchPoints > 0;

    if (!isTouchDevice && card && glare) {
        const handleMouseMove = (e) => {
            const rect = card.getBoundingClientRect();
            const x = e.clientX - rect.left;
            const y = e.clientY - rect.top;

            const centerX = rect.width / 2;
            const centerY = rect.height / 2;

            const rotateX = ((y - centerY) / centerY) * -8;
            const rotateY = ((x - centerX) / centerX) * 8;

            card.style.transform = `perspective(1000px) rotateX(${rotateX.toFixed(2)}deg) rotateY(${rotateY.toFixed(2)}deg)`;

            glare.style.opacity = "1";
            glare.style.background = `radial-gradient(circle at ${(x / rect.width) * 100}% ${(y / rect.height) * 100}%, rgba(255, 255, 255, 0.45) 0%, rgba(255, 255, 255, 0) 65%)`;
        };

        const handleMouseLeave = () => {
            card.style.transform = "perspective(1000px) rotateX(0deg) rotateY(0deg)";
            glare.style.opacity = "0";
        };

        card.addEventListener("mousemove", handleMouseMove);
        card.addEventListener("mouseleave", handleMouseLeave);
    }

    // ---------------------------------------------------------------------------
    // 4. ระบบ One-Click Copy รหัสประจำตัว & Toast แจ้งเตือน
    // ---------------------------------------------------------------------------
    const copyBtn = document.getElementById("copy-id-btn");
    const studentIdEl = document.getElementById("student-id");
    const copyBadge = document.getElementById("copy-badge");
    const toast = document.getElementById("toast");
    let toastTimeout;

    const showToast = (message) => {
        if (!toast) return;
        toast.textContent = message;
        toast.classList.add("show");

        clearTimeout(toastTimeout);
        toastTimeout = setTimeout(() => {
            toast.classList.remove("show");
        }, 2200);
    };

    if (copyBtn && studentIdEl) {
        copyBtn.addEventListener("click", async () => {
            const studentId = studentIdEl.textContent.trim();

            try {
                await navigator.clipboard.writeText(studentId);

                if (copyBadge) {
                    copyBadge.innerHTML = `<span class="copy-icon">✓</span><span class="copy-text">คัดลอกแล้ว</span>`;
                    copyBadge.style.backgroundColor = "#16a34a";
                    copyBadge.style.color = "#ffffff";
                }

                showToast("คัดลอกรหัสประจำตัวเรียบร้อยแล้ว! 📋");

                setTimeout(() => {
                    if (copyBadge) {
                        copyBadge.innerHTML = `<span class="copy-icon">📋</span><span class="copy-text">คัดลอก</span>`;
                        copyBadge.style.backgroundColor = "";
                        copyBadge.style.color = "";
                    }
                }, 2000);
            } catch (err) {
                showToast("คัดลอก: " + studentId);
            }
        });
    }
});

// ---------------------------------------------------------------------------
// 5. ทดสอบการเชื่อมต่อ Supabase และอ่านข้อมูลจากตาราง profiles
// ---------------------------------------------------------------------------
window.testConnection = async function testConnection() {
    try {
        const { data, error } = await window.supabaseClient
            .from('profiles')
            .select('id, full_name, nickname, bio')
            .order('id', { ascending: true })
            .limit(1)
            .maybeSingle();
        if (error) throw error;
        if (!data) return console.warn("⚠️ ไม่พบแถวที่อ่านได้ใน profiles");
        console.log("✅ เชื่อมต่อ Supabase สำเร็จ");
        console.log("✅ อ่านข้อมูลจากตาราง profiles สำเร็จ");
        console.log(data);
    } catch (error) {
        console.error("❌ เชื่อมต่อหรืออ่านข้อมูลไม่สำเร็จ", error.message);
    }
};

window.testConnection();