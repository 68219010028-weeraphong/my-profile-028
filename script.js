// ==========================================
// 1. ตั้งค่าการเชื่อมต่อ Supabase
// ==========================================
const NEXT_PUBLIC_SUPABASE_URL = "https://gspfjbcbdpkoosiiqpex.supabase.co";
const NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY = "sb_publishable__w6_2W5m2JNO3U09HBLfHw_qMBzZM05";

window.supabaseClient = window.supabase
  ? window.supabase.createClient(
    NEXT_PUBLIC_SUPABASE_URL,
    NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY
  )
  : null;

// ==========================================
// 2. ระบบปุ่มทักทาย (หน้า index.html)
// ==========================================
const greetBtn = document.getElementById("greet-btn");
const greetingText = document.getElementById("greeting-text");

if (greetBtn && greetingText) {
  const messages = [
    "ยินดีต้อนรับเข้าสู่หน้าโปรไฟล์ของฉัน!",
    "สวัสดีค่ะ! ยินดีที่ได้รู้จักนะคะ 😊",
    "ขอให้วันนี้เป็นวันที่ดีของคุณ! ✨",
    "ขอบคุณที่แวะเข้ามาชมเว็บไซต์ค่ะ! 🎉",
  ];

  let currentIndex = 0;

  greetBtn.addEventListener("click", () => {
    currentIndex = (currentIndex + 1) % messages.length;
    greetingText.textContent = messages[currentIndex];
  });
}

// ==========================================
// 3. ระบบฟอร์มสมัครสมาชิก (หน้า register.html) เชื่อมต่อ Supabase
// ==========================================
const registerForm = document.getElementById("register-form");

if (registerForm) {
  registerForm.addEventListener("submit", async (event) => {
    event.preventDefault();

    if (!window.supabaseClient) {
      alert("ไม่พบไลบรารี Supabase กรุณาตรวจสอบว่าได้ใส่ <script> CDN ใน register.html แล้ว");
      return;
    }

    // ดึงค่าจากฟอร์มให้ตรงกับ id และ name ใน register.html
    const fullname = document.getElementById("fullname").value.trim();
    const email = document.getElementById("email").value.trim();
    const password = document.getElementById("password").value;
    const phone = document.getElementById("phone").value.trim();
    const birthdate = document.getElementById("birthdate").value;
    const genderInput = document.querySelector('input[name="gender"]:checked');
    const gender = genderInput ? genderInput.value : "";

    // ดึงงานอดิเรกที่ติ๊กเลือกทั้งหมดเป็น Array
    const hobbies = Array.from(
      document.querySelectorAll('input[name="hobby"]:checked')
    ).map((checkbox) => checkbox.value);

    const education = document.getElementById("education").value;

    const submitBtn = registerForm.querySelector(".btn-submit");
    if (submitBtn) {
      submitBtn.disabled = true;
      submitBtn.textContent = "กำลังบันทึก...";
    }

    try {
      const { error } = await window.supabaseClient
        .from("members")
        .insert([
          {
            fullname,
            email,
            password,
            phone,
            birthdate,
            gender,
            hobby: hobbies,
            education,
          },
        ]);

      if (error) {
        if (error.code === "23505") {
          alert("อีเมลนี้ถูกใช้งานแล้ว กรุณาใช้อีเมลอื่น");
        } else {
          alert("เกิดข้อผิดพลาดในการบันทึกข้อมูล: " + error.message);
        }
        console.error("Supabase Error:", error);
        return;
      }

      alert(`ลงทะเบียนสำเร็จ! ยินดีต้อนรับคุณ ${fullname}`);
      registerForm.reset();
    } catch (err) {
      console.error("Unexpected Error:", err);
      alert("ไม่สามารถเชื่อมต่อฐานข้อมูลได้ กรุณาลองใหม่อีกครั้ง");
    } finally {
      if (submitBtn) {
        submitBtn.disabled = false;
        submitBtn.textContent = "สมัครสมาชิก";
      }
    }
  });
}