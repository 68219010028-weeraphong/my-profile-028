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

const registerForm = document.getElementById("register-form");

if (registerForm) {
  registerForm.addEventListener("submit", (event) => {
    event.preventDefault();
    const fullname = document.getElementById("fullname").value;
    alert(`ลงทะเบียนสำเร็จ! ยินดีต้อนรับคุณ ${fullname}`);
    registerForm.reset();
  });
}