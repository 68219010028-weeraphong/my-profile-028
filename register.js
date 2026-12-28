/* ==============================================================================
 * register.js - เชื่อมฟอร์มสมัครสมาชิก (register.html) กับ Supabase Auth
 * ใช้ window.supabaseClient จาก supabase-client.js
 * ข้อมูลเพิ่มเติมส่งผ่าน options.data เพื่อให้ Trigger ในฐานข้อมูลบันทึกลง public.members
 * ============================================================================== */

(() => {
    const ALLOWED_GENDERS = new Set(["male", "female", "other"]);
    const ALLOWED_HOBBIES = new Set(["coding", "reading", "music", "sport"]);
    const ALLOWED_EDUCATION = new Set([
        "m3",
        "m6",
        "vocational",
        "high_vocational",
        "bachelor",
        "other",
    ]);

    const MIN_PASSWORD_LENGTH = 8;
    const MIN_FULL_NAME_LENGTH = 1;
    const MAX_FULL_NAME_LENGTH = 150;
    const MAX_EMAIL_LENGTH = 254;
    const MIN_PHONE_LENGTH = 9;
    const MAX_PHONE_LENGTH = 20;
    const MIN_PHONE_DIGITS = 9;
    const MAX_PHONE_DIGITS = 15;
    const MIN_BIRTHDATE = "1900-01-01";

    const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
    const PHONE_REGEX = /^\+?[0-9][0-9 ()-]+$/;
    const DATE_REGEX = /^([0-9]{4})-([0-9]{2})-([0-9]{2})$/;

    const charLength = (str) => Array.from(str).length;
    const getUtcTodayIso = () => new Date().toISOString().slice(0, 10);

    const isValidCalendarDate = (dateText) => {
        const match = DATE_REGEX.exec(dateText);
        if (!match) return false;

        const year = Number(match[1]);
        const month = Number(match[2]);
        const day = Number(match[3]);
        const check = new Date(Date.UTC(year, month - 1, day));

        return (
            check.getUTCFullYear() === year &&
            check.getUTCMonth() === month - 1 &&
            check.getUTCDate() === day
        );
    };

    const getErrorMessage = (error) => {
        if (!error) {
            return "ไม่สามารถดำเนินการสมัครสมาชิกได้ กรุณาลองใหม่อีกครั้ง";
        }

        const code = typeof error.code === "string" ? error.code : "";
        const status = typeof error.status === "number" ? error.status : 0;
        const name = typeof error.name === "string" ? error.name : "";

        if (
            status === 429 ||
            code === "over_email_send_rate_limit" ||
            code === "over_request_rate_limit"
        ) {
            return "มีการส่งคำขอบ่อยเกินไป กรุณารอสักครู่แล้วลองใหม่อีกครั้ง";
        }

        if (code === "weak_password") {
            return "รหัสผ่านยังไม่ปลอดภัยตามเงื่อนไขของระบบ กรุณาตั้งรหัสผ่านให้แข็งแรงขึ้น";
        }

        if (name === "TypeError" || name === "AuthRetryableFetchError") {
            return "ไม่สามารถเชื่อมต่อระบบสมัครสมาชิกได้ กรุณาตรวจสอบอินเทอร์เน็ตแล้วลองใหม่อีกครั้ง";
        }

        // ข้อความทั่วไปเพื่อไม่เปิดเผยว่าอีเมลนี้มีบัญชีอยู่แล้วหรือไม่
        return "ไม่สามารถดำเนินการสมัครสมาชิกได้ในขณะนี้ กรุณาตรวจสอบข้อมูลแล้วลองใหม่อีกครั้ง";
    };

    const initRegisterForm = () => {
        const form = document.getElementById("register-form");
        if (!form) return;

        // ป้องกันการผูกเหตุการณ์ submit ซ้ำ
        if (form.dataset.registerBound === "true") return;
        form.dataset.registerBound = "true";

        const fullnameInput = document.getElementById("fullname");
        const emailInput = document.getElementById("email");
        const passwordInput = document.getElementById("password");
        const phoneInput = document.getElementById("phone");
        const birthdateInput = document.getElementById("birthdate");
        const genderGroup = document.getElementById("gender-group");
        const hobbiesGroup = document.getElementById("hobbies-group");
        const educationSelect = document.getElementById("education");
        const submitBtn = form.querySelector(".btn-submit");
        const resetBtn = form.querySelector(".btn-reset");
        const statusEl = document.getElementById("form-status");

        const defaultSubmitText = submitBtn ? submitBtn.textContent : "สมัครสมาชิก";

        const fieldControls = {
            fullname: fullnameInput,
            email: emailInput,
            password: passwordInput,
            phone: phoneInput,
            birthdate: birthdateInput,
            gender: genderGroup,
            hobbies: hobbiesGroup,
            education: educationSelect,
        };

        const fieldErrors = {
            fullname: document.getElementById("fullname-error"),
            email: document.getElementById("email-error"),
            password: document.getElementById("password-error"),
            phone: document.getElementById("phone-error"),
            birthdate: document.getElementById("birthdate-error"),
            gender: document.getElementById("gender-error"),
            hobbies: document.getElementById("hobbies-error"),
            education: document.getElementById("education-error"),
        };

        if (birthdateInput) {
            birthdateInput.setAttribute("max", getUtcTodayIso());
        }

        const setStatus = (type, message) => {
            if (!statusEl) return;
            statusEl.className = "form-status";
            if (type) {
                statusEl.classList.add(`is-${type}`);
            }
            statusEl.textContent = message;
        };

        const setFieldError = (fieldKey, message) => {
            const errorEl = fieldErrors[fieldKey];
            const controlEl = fieldControls[fieldKey];
            if (errorEl) {
                errorEl.textContent = message;
            }
            if (controlEl) {
                if (message) {
                    controlEl.classList.add("input-invalid");
                    controlEl.setAttribute("aria-invalid", "true");
                } else {
                    controlEl.classList.remove("input-invalid");
                    controlEl.removeAttribute("aria-invalid");
                }
            }
        };

        const clearAllErrors = () => {
            Object.keys(fieldErrors).forEach((key) => setFieldError(key, ""));
        };

        const setSubmittingState = (submitting) => {
            if (submitBtn) {
                submitBtn.disabled = submitting;
                submitBtn.textContent = submitting
                    ? "กำลังสมัครสมาชิก..."
                    : defaultSubmitText;
            }
            if (resetBtn) {
                resetBtn.disabled = submitting;
            }
        };

        const validateForm = () => {
            const errors = {};
            const todayUtc = getUtcTodayIso();

            if (birthdateInput) {
                birthdateInput.setAttribute("max", todayUtc);
            }

            const fullName = fullnameInput ? fullnameInput.value.trim() : "";
            const fullNameLen = charLength(fullName);
            if (!fullName) {
                errors.fullname = "กรุณากรอกชื่อ–นามสกุล";
            } else if (
                fullNameLen < MIN_FULL_NAME_LENGTH ||
                fullNameLen > MAX_FULL_NAME_LENGTH
            ) {
                errors.fullname = `ชื่อ–นามสกุลต้องมีความยาว ${MIN_FULL_NAME_LENGTH}–${MAX_FULL_NAME_LENGTH} ตัวอักษร`;
            }

            const email = emailInput ? emailInput.value.trim() : "";
            if (!email) {
                errors.email = "กรุณากรอกอีเมล";
            } else if (email.length > MAX_EMAIL_LENGTH || !EMAIL_REGEX.test(email)) {
                errors.email = "กรุณากรอกรูปแบบอีเมลให้ถูกต้อง";
            }

            // ไม่ตัดช่องว่างของรหัสผ่าน เพื่อให้ส่งค่าตรงตามที่ผู้ใช้ตั้ง
            const password = passwordInput ? passwordInput.value : "";
            if (!password) {
                errors.password = "กรุณากรอกรหัสผ่าน";
            } else if (charLength(password) < MIN_PASSWORD_LENGTH) {
                errors.password = `รหัสผ่านต้องมีความยาวอย่างน้อย ${MIN_PASSWORD_LENGTH} ตัวอักษร`;
            }

            const phone = phoneInput ? phoneInput.value.trim() : "";
            const phoneLen = charLength(phone);
            const phoneDigits = phone.replace(/[^0-9]/g, "").length;
            if (!phone) {
                errors.phone = "กรุณากรอกเบอร์โทรศัพท์";
            } else if (
                phoneLen < MIN_PHONE_LENGTH ||
                phoneLen > MAX_PHONE_LENGTH ||
                !PHONE_REGEX.test(phone) ||
                phoneDigits < MIN_PHONE_DIGITS ||
                phoneDigits > MAX_PHONE_DIGITS
            ) {
                errors.phone =
                    "กรุณากรอกเบอร์โทรศัพท์ให้ถูกต้อง (ตัวเลข 9–15 หลัก ความยาว 9–20 ตัวอักษร ใช้ - เว้นวรรค () หรือ + นำหน้าได้)";
            }

            const birthdate = birthdateInput ? birthdateInput.value.trim() : "";
            if (!birthdate) {
                errors.birthdate = "กรุณาเลือกวันเดือนปีเกิด";
            } else if (!isValidCalendarDate(birthdate)) {
                errors.birthdate = "กรุณากรอกวันเดือนปีเกิดให้ถูกต้อง (YYYY-MM-DD)";
            } else if (birthdate < MIN_BIRTHDATE || birthdate > todayUtc) {
                errors.birthdate = `วันเดือนปีเกิดต้องอยู่ระหว่าง ${MIN_BIRTHDATE} ถึง ${todayUtc}`;
            }

            const checkedGender = form.querySelector('input[name="gender"]:checked');
            const gender = checkedGender ? checkedGender.value : "";
            if (!gender) {
                errors.gender = "กรุณาเลือกเพศ";
            } else if (!ALLOWED_GENDERS.has(gender)) {
                errors.gender = "ค่าเพศที่เลือกไม่ถูกต้อง";
            }

            const rawHobbies = Array.from(
                form.querySelectorAll('input[name="hobby"]:checked')
            ).map((checkbox) => checkbox.value);
            const hasInvalidHobby = rawHobbies.some(
                (hobby) => !ALLOWED_HOBBIES.has(hobby)
            );
            const hobbies = Array.from(new Set(rawHobbies));
            if (hasInvalidHobby || hobbies.length > ALLOWED_HOBBIES.size) {
                errors.hobbies = "ค่างานอดิเรกที่เลือกไม่ถูกต้อง";
            }

            const education = educationSelect ? educationSelect.value : "";
            if (!education) {
                errors.education = "กรุณาเลือกระดับการศึกษา";
            } else if (!ALLOWED_EDUCATION.has(education)) {
                errors.education = "ระดับการศึกษาที่เลือกไม่ถูกต้อง";
            }

            return {
                errors,
                values: {
                    email,
                    password,
                    metadata: {
                        full_name: fullName,
                        phone,
                        birthdate,
                        gender,
                        hobbies,
                        education,
                    },
                },
            };
        };

        const focusFirstInvalid = (errors) => {
            const order = [
                "fullname",
                "email",
                "password",
                "phone",
                "birthdate",
                "gender",
                "hobbies",
                "education",
            ];
            for (const key of order) {
                if (!errors[key]) continue;
                const target =
                    key === "gender"
                        ? form.querySelector('input[name="gender"]')
                        : key === "hobbies"
                            ? form.querySelector('input[name="hobby"]')
                            : fieldControls[key];
                if (target && typeof target.focus === "function") {
                    target.focus();
                }
                break;
            }
        };

        let isSubmitting = false;
        let isProgrammaticReset = false;

        // ล้างข้อความแจ้งเตือนเฉพาะช่องเมื่อผู้ใช้แก้ไขข้อมูล
        if (fullnameInput) {
            fullnameInput.addEventListener("input", () => setFieldError("fullname", ""));
        }
        if (emailInput) {
            emailInput.addEventListener("input", () => setFieldError("email", ""));
        }
        if (passwordInput) {
            passwordInput.addEventListener("input", () => setFieldError("password", ""));
        }
        if (phoneInput) {
            phoneInput.addEventListener("input", () => setFieldError("phone", ""));
        }
        if (birthdateInput) {
            birthdateInput.addEventListener("input", () => setFieldError("birthdate", ""));
            birthdateInput.addEventListener("change", () => setFieldError("birthdate", ""));
        }
        form.querySelectorAll('input[name="gender"]').forEach((radio) => {
            radio.addEventListener("change", () => setFieldError("gender", ""));
        });
        form.querySelectorAll('input[name="hobby"]').forEach((checkbox) => {
            checkbox.addEventListener("change", () => setFieldError("hobbies", ""));
        });
        if (educationSelect) {
            educationSelect.addEventListener("change", () => setFieldError("education", ""));
        }

        form.addEventListener("reset", () => {
            clearAllErrors();
            if (!isProgrammaticReset) {
                setStatus("", "");
            }
        });

        form.addEventListener("submit", async (event) => {
            event.preventDefault();

            if (isSubmitting) return;

            clearAllErrors();
            const { errors, values } = validateForm();

            if (Object.keys(errors).length > 0) {
                Object.entries(errors).forEach(([key, msg]) => {
                    setFieldError(key, msg);
                });
                setStatus("error", "กรุณาตรวจสอบข้อมูลในช่องที่แจ้งเตือนให้ถูกต้องก่อนสมัครสมาชิก");
                focusFirstInvalid(errors);
                return;
            }

            if (
                !window.supabaseClient ||
                !window.supabaseClient.auth ||
                typeof window.supabaseClient.auth.signUp !== "function"
            ) {
                setStatus(
                    "error",
                    "ไม่พบการเชื่อมต่อ Supabase กรุณาตรวจสอบลำดับการโหลดสคริปต์ในหน้านี้"
                );
                return;
            }

            isSubmitting = true;
            setSubmittingState(true);
            setStatus("loading", "กำลังส่งข้อมูลสมัครสมาชิก กรุณารอสักครู่...");

            try {
                // ส่งเฉพาะฟิลด์ที่ Trigger อ่านเท่านั้น และห้ามใส่รหัสผ่านใน options.data หรือ log
                const { data, error } = await window.supabaseClient.auth.signUp({
                    email: values.email,
                    password: values.password,
                    options: {
                        data: {
                            full_name: values.metadata.full_name,
                            phone: values.metadata.phone,
                            birthdate: values.metadata.birthdate,
                            gender: values.metadata.gender,
                            hobbies: values.metadata.hobbies,
                            education: values.metadata.education,
                        },
                    },
                });

                if (error) {
                    setStatus("error", getErrorMessage(error));
                    return;
                }

                if (!data || !data.user) {
                    setStatus(
                        "error",
                        "ไม่สามารถยืนยันผลการสมัครสมาชิกได้ กรุณาลองใหม่อีกครั้ง"
                    );
                    return;
                }

                isProgrammaticReset = true;
                form.reset();
                isProgrammaticReset = false;

                if (data.session) {
                    setStatus(
                        "success",
                        "สมัครสมาชิกและเข้าสู่ระบบเรียบร้อยแล้ว บัญชีและข้อมูลสมาชิกถูกบันทึกแล้ว"
                    );
                } else {
                    // ใช้ข้อความกลางๆ ทั้งกรณีบัญชีใหม่รอตรวจอีเมลและกรณีอีเมลเดิม เพื่อไม่เปิดเผยสถานะบัญชี
                    setStatus(
                        "info",
                        "ส่งคำขอสมัครสมาชิกแล้ว หากอีเมลนี้สามารถลงทะเบียนได้ กรุณาตรวจสอบกล่องจดหมาย (รวมถึงจดหมายขยะ) เพื่อยืนยันอีเมล"
                    );
                }
            } catch (err) {
                setStatus("error", getErrorMessage(err));
            } finally {
                isProgrammaticReset = false;
                isSubmitting = false;
                setSubmittingState(false);
            }
        });
    };

    if (document.readyState === "loading") {
        document.addEventListener("DOMContentLoaded", initRegisterForm, {
            once: true,
        });
    } else {
        initRegisterForm();
    }
})();
