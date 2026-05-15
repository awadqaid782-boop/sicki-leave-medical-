const ADMIN_USERNAME = "awadqaid782";
const ADMIN_PASSWORD = "1234567";

const SUPABASE_URL = "https://sewcgbjaiuwpifbieqcl.supabase.co";
const SUPABASE_KEY = "sb_publishable_P2LFkKdGbToWYB1cpgTXxQ_3o4qL5Xp";

const BUCKET_NAME = "documents";

let currentFileLink = "";
let db = null;

window.onload = function () {
    const params = new URLSearchParams(window.location.search);
    const viewId = params.get("view");

    if (viewId) {
        showPublicViewer(viewId);
        return;
    }

    const isLoggedIn = localStorage.getItem("isLoggedIn");

    if (isLoggedIn === "true") {
        showDashboard();
        loadPreviousFiles();
    } else {
        showLogin();
    }
};

function isSupabaseReady() {
    return (
        SUPABASE_URL.startsWith("https://") &&
        SUPABASE_URL.includes(".supabase.co") &&
        SUPABASE_KEY.startsWith("sb_publishable_") &&
        SUPABASE_KEY.length > 40
    );
}

function getDb() {
    if (!window.supabase) {
        throw new Error("مكتبة Supabase غير محملة. تأكد من وجود رابط supabase-js في index.html");
    }

    if (!isSupabaseReady()) {
        throw new Error("ضع رابط Supabase والمفتاح الكامل داخل script.js أولًا");
    }

    if (!db) {
        db = window.supabase.createClient(SUPABASE_URL, SUPABASE_KEY);
    }

    return db;
}

function showLogin() {
    document.getElementById("loginPage").classList.remove("hidden");
    document.getElementById("dashboardPage").classList.add("hidden");
}

function showDashboard() {
    document.getElementById("loginPage").classList.add("hidden");
    document.getElementById("dashboardPage").classList.remove("hidden");
}

function login() {
    const username = document.getElementById("username").value.trim();
    const password = document.getElementById("password").value.trim();
    const message = document.getElementById("loginMessage");

    if (username === ADMIN_USERNAME && password === ADMIN_PASSWORD) {
        localStorage.setItem("isLoggedIn", "true");
        message.innerHTML = "";
        showDashboard();
        loadPreviousFiles();
    } else {
        message.innerHTML =
            '<div class="message error">اسم المستخدم أو كلمة المرور غير صحيحة</div>';
    }
}

function logout() {
    localStorage.removeItem("isLoggedIn");
    currentFileLink = "";
    showLogin();
}

async function uploadFile() {
    const fileInput = document.getElementById("documentFile");
    const uploadMessage = document.getElementById("uploadMessage");
    const resultBox = document.getElementById("resultBox");
    const resultLink = document.getElementById("resultLink");

    uploadMessage.innerHTML = "";
    resultBox.classList.add("hidden");

    if (!fileInput.files || fileInput.files.length === 0) {
        uploadMessage.innerHTML =
            '<div class="message error">الرجاء اختيار ملف أولًا</div>';
        return;
    }

    const file = fileInput.files[0];

    const allowedTypes = [
        "application/pdf",
        "image/png",
        "image/jpeg",
        "image/webp",
        "image/gif"
    ];

    if (!allowedTypes.includes(file.type)) {
        uploadMessage.innerHTML =
            '<div class="message error">يسمح فقط برفع PDF أو الصور</div>';
        return;
    }

    if (file.size > 50 * 1024 * 1024) {
        uploadMessage.innerHTML =
            '<div class="message error">حجم الملف أكبر من 50MB</div>';
        return;
    }

    try {
        const client = getDb();

        uploadMessage.innerHTML =
            '<div class="message info-message">جارٍ تحميل الملف...</div>';

        const id = makeUuid();
        const safeName = sanitizeFileName(file.name);
        const filePath = id + "/" + safeName;

        const uploadResult = await client.storage
            .from(BUCKET_NAME)
            .upload(filePath, file, {
                contentType: file.type,
                upsert: false
            });

        if (uploadResult.error) {
            throw uploadResult.error;
        }

        const publicResult = client.storage
            .from(BUCKET_NAME)
            .getPublicUrl(filePath);

        const publicUrl = publicResult.data.publicUrl;

        const insertResult = await client
            .from("documents")
            .insert({
                id: id,
                original_name: file.name,
                file_path: filePath,
                public_url: publicUrl,
                mime_type: file.type,
                file_size: file.size
            })
            .select()
            .single();

        if (insertResult.error) {
            throw insertResult.error;
        }

        currentFileLink = createViewLink(id);

        resultLink.textContent = currentFileLink;
        resultBox.classList.remove("hidden");

        uploadMessage.innerHTML =
            '<div class="message success">تم تحميل الملف وإنشاء رابط العرض بنجاح</div>';

        fileInput.value = "";
        loadPreviousFiles();
    } catch (error) {
        uploadMessage.innerHTML =
            '<div class="message error">' +
            escapeHtml(error.message || "حدث خطأ أثناء رفع الملف") +
            "</div>";
    }
}

async function loadPreviousFiles() {
    const list = document.getElementById("previousFiles");

    list.innerHTML =
        '<div class="empty-state">جارٍ تحميل الملفات السابقة...</div>';

    try {
        const client = getDb();

        const result = await client
            .from("documents")
            .select("*")
            .order("created_at", { ascending: false });

        if (result.error) {
            throw result.error;
        }

        const documents = result.data || [];

        updateStats(documents);

        if (documents.length === 0) {
            list.innerHTML =
                '<div class="empty-state">لا توجد ملفات مرفوعة حتى الآن.</div>';
            return;
        }

        list.innerHTML = "";

        documents.forEach(function (doc) {
            const link = createViewLink(doc.id);
            const visits = Number(doc.visits || 0);

            const item = document.createElement("div");
            item.className = "file-item";

            const fileName = document.createElement("div");
            fileName.className = "file-name";
            fileName.textContent =
                "📄 " + (doc.original_name || "ملف بدون اسم");

            const meta = document.createElement("div");
            meta.className = "file-meta";

            const dateRow = document.createElement("div");
            dateRow.className = "meta-row";

            const dateLabel = document.createElement("span");
            dateLabel.className = "meta-label";
            dateLabel.textContent = "تاريخ الرفع";

            const dateValue = document.createElement("span");
            dateValue.className = "meta-value";
            dateValue.textContent = formatDate(doc.created_at);

            dateRow.appendChild(dateLabel);
            dateRow.appendChild(dateValue);

            const visitsRow = document.createElement("div");
            visitsRow.className = "meta-row";

            const visitsLabel = document.createElement("span");
            visitsLabel.className = "meta-label";
            visitsLabel.textContent = "عدد الزيارات";

            const visitsValue = document.createElement("span");
            visitsValue.className = "visits-badge";
            visitsValue.textContent = "👁️ " + visits;

            visitsRow.appendChild(visitsLabel);
            visitsRow.appendChild(visitsValue);

            meta.appendChild(dateRow);
            meta.appendChild(visitsRow);

            const actions = document.createElement("div");
            actions.className = "file-actions";

            const copyButton = document.createElement("button");
            copyButton.className = "btn-success";
            copyButton.textContent = "نسخ الرابط";
            copyButton.onclick = function () {
                copyText(link);
            };

            const viewButton = document.createElement("button");
            viewButton.className = "btn-info";
            viewButton.textContent = "عرض الملف";
            viewButton.onclick = function () {
                window.open(link, "_blank");
            };

            actions.appendChild(copyButton);
            actions.appendChild(viewButton);

            item.appendChild(fileName);
            item.appendChild(meta);
            item.appendChild(actions);

            list.appendChild(item);
        });
    } catch (error) {
        updateStats([]);

        list.innerHTML =
            '<div class="empty-state" style="color:#b00020;">حدث خطأ أثناء تحميل الملفات السابقة:<br>' +
            escapeHtml(error.message || "") +
            "</div>";
    }
}

async function showPublicViewer(id) {
    document.body.innerHTML = '<div style="min-height:100vh;background:#f3f6fb;"></div>';

    try {
        const client = getDb();

        const result = await client
            .from("documents")
            .select("*")
            .eq("id", id)
            .single();

        if (result.error || !result.data) {
            throw new Error("الملف غير موجود");
        }

        const doc = result.data;

        await client.rpc("increment_document_visits", {
            doc_id: id
        });

        const title = escapeHtml(doc.original_name || "عرض الملف");
        const fileUrl = doc.public_url;
        const safeFileUrl = escapeHtmlAttribute(fileUrl);
        const mimeType = doc.mime_type || "";

        if (mimeType === "application/pdf") {
            document.body.innerHTML = `
                <div style="min-height:100vh;background:#f3f6fb;font-family:Tahoma,Arial;padding:0;">
                    <div id="pdfViewer" style="display:flex;flex-direction:column;gap:16px;align-items:flex-start;width:100%;overflow-x:auto;background:#f3f6fb;"></div>
                </div>
            `;

            renderPdfFile(fileUrl, doc.file_path);
        } else if (mimeType.startsWith("image/")) {
            document.body.innerHTML = `
                <div style="min-height:100vh;background:#f3f6fb;display:flex;align-items:center;justify-content:center;padding:10px;">
                    <img src="${safeFileUrl}" alt="${title}" style="max-width:100%;max-height:100vh;border-radius:12px;background:white;box-shadow:0 8px 25px rgba(0,0,0,0.12);">
                </div>
            `;
        } else {
            document.body.innerHTML = `
                <div style="min-height:100vh;display:flex;align-items:center;justify-content:center;font-family:Tahoma,Arial;background:#f3f6fb;text-align:center;padding:20px;">
                    <div style="background:white;padding:24px;border-radius:20px;box-shadow:0 10px 35px rgba(0,0,0,0.12);">
                        <h2>${title}</h2>
                        <a href="${safeFileUrl}" target="_blank" style="display:block;background:#0056b3;color:white;text-decoration:none;padding:14px 18px;border-radius:14px;font-weight:bold;">
                            فتح الملف
                        </a>
                    </div>
                </div>
            `;
        }
    } catch (error) {
        document.body.innerHTML =
            '<div style="min-height:100vh;display:flex;align-items:center;justify-content:center;font-family:Tahoma,Arial;background:#fff3f3;color:#b00020;text-align:center;padding:20px;">' +
            escapeHtml(error.message || "تعذر عرض الملف") +
            "</div>";
    }
}

async function renderPdfFile(fileUrl, filePath) {
    const viewer = document.getElementById("pdfViewer");

    if (!viewer) {
        return;
    }

    viewer.innerHTML = "";

    try {
        await loadPdfJs();

        if (!window.pdfjsLib) {
            throw new Error("تعذر تحميل عارض PDF");
        }

        window.pdfjsLib.GlobalWorkerOptions.workerSrc =
            "https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.worker.min.js";

        let pdfSource;

        if (filePath) {
            const client = getDb();

            const downloadResult = await client.storage
                .from(BUCKET_NAME)
                .download(filePath);

            if (downloadResult.error) {
                throw downloadResult.error;
            }

            const arrayBuffer = await downloadResult.data.arrayBuffer();

            pdfSource = {
                data: new Uint8Array(arrayBuffer)
            };
        } else {
            pdfSource = {
                url: fileUrl,
                withCredentials: false
            };
        }

        const pdf = await window.pdfjsLib.getDocument(pdfSource).promise;

        viewer.innerHTML = "";

        const isMobile =
            window.innerWidth <= 950 ||
            /Android|iPhone|iPad|iPod|Mobile/i.test(navigator.userAgent);

        const screenWidth = window.innerWidth;
        const outputScale = 1.2;

        viewer.style.display = "flex";
        viewer.style.flexDirection = "column";
        viewer.style.gap = isMobile ? "16px" : "22px";
        viewer.style.alignItems = isMobile ? "flex-start" : "center";
        viewer.style.overflowX = isMobile ? "auto" : "hidden";
        viewer.style.width = "100%";
        viewer.style.padding = isMobile ? "0" : "16px";
        viewer.style.background = "#f3f6fb";

        for (let pageNumber = 1; pageNumber <= pdf.numPages; pageNumber++) {
            const page = await pdf.getPage(pageNumber);
            const baseViewport = page.getViewport({ scale: 1 });

            let cssWidth;

            if (isMobile) {
                cssWidth = Math.max(screenWidth * 1.35, 620);
            } else {
                cssWidth = Math.min(screenWidth - 40, 950);
            }

            const cssScale = cssWidth / baseViewport.width;
            const cssHeight = baseViewport.height * cssScale;

            const viewport = page.getViewport({
                scale: cssScale * outputScale
            });

            const canvas = document.createElement("canvas");
            const context = canvas.getContext("2d", {
                alpha: false
            });

            canvas.width = Math.floor(viewport.width);
            canvas.height = Math.floor(viewport.height);

            canvas.style.width = cssWidth + "px";
            canvas.style.height = cssHeight + "px";
            canvas.style.background = "white";
            canvas.style.display = "block";

            const pageBox = document.createElement("div");
            pageBox.style.display = "block";
            pageBox.style.width = cssWidth + "px";
            pageBox.style.background = "white";
            pageBox.style.margin = "0";
            pageBox.style.padding = "0";
            pageBox.style.overflow = "hidden";

            if (isMobile) {
                pageBox.style.borderRadius = "0";
                pageBox.style.boxShadow = "none";
            } else {
                pageBox.style.borderRadius = "18px";
                pageBox.style.boxShadow = "0 8px 28px rgba(0,0,0,0.14)";
            }

            pageBox.appendChild(canvas);
            viewer.appendChild(pageBox);

            await page.render({
                canvasContext: context,
                viewport: viewport
            }).promise;
        }
    } catch (error) {
        viewer.innerHTML =
            '<div style="color:#b00020;background:#ffe5e5;padding:18px;border-radius:16px;text-align:center;line-height:1.8;margin:20px;">' +
            'تعذر عرض PDF داخل الصفحة.<br>' +
            '<a href="' +
            escapeHtmlAttribute(fileUrl) +
            '" target="_blank" style="display:inline-block;margin-top:12px;background:#0056b3;color:white;text-decoration:none;padding:14px 22px;border-radius:14px;font-weight:bold;">فتح الملف مباشرة</a>' +
            '</div>';
    }
}

function loadPdfJs() {
    return new Promise(function (resolve, reject) {
        if (window.pdfjsLib) {
            resolve();
            return;
        }

        const existing = document.querySelector('script[data-pdfjs="true"]');

        if (existing) {
            existing.onload = function () {
                resolve();
            };
            existing.onerror = function () {
                reject(new Error("تعذر تحميل PDF.js"));
            };
            return;
        }

        const script = document.createElement("script");
        script.src =
            "https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.min.js";
        script.setAttribute("data-pdfjs", "true");

        script.onload = function () {
            resolve();
        };

        script.onerror = function () {
            reject(new Error("تعذر تحميل PDF.js"));
        };

        document.head.appendChild(script);
    });
}

function createViewLink(id) {
    const cleanPath = window.location.origin + window.location.pathname;
    return cleanPath + "?view=" + encodeURIComponent(id);
}

function copyCurrentLink() {
    if (!currentFileLink) {
        return;
    }

    copyText(currentFileLink);
}

function viewCurrentFile() {
    if (!currentFileLink) {
        return;
    }

    window.open(currentFileLink, "_blank");
}

function updateStats(documents) {
    const totalFiles = documents.length;
    const totalVisits = documents.reduce(function (sum, doc) {
        return sum + Number(doc.visits || 0);
    }, 0);

    document.getElementById("totalFiles").textContent = totalFiles;
    document.getElementById("totalVisits").textContent = totalVisits;
}

function copyText(text) {
    if (navigator.clipboard && navigator.clipboard.writeText) {
        navigator.clipboard
            .writeText(text)
            .then(function () {
                alert("تم نسخ الرابط بنجاح");
            })
            .catch(function () {
                fallbackCopy(text);
            });
    } else {
        fallbackCopy(text);
    }
}

function fallbackCopy(text) {
    const textarea = document.createElement("textarea");
    textarea.value = text;
    textarea.style.position = "fixed";
    textarea.style.opacity = "0";
    document.body.appendChild(textarea);
    textarea.focus();
    textarea.select();

    try {
        document.execCommand("copy");
        alert("تم نسخ الرابط بنجاح");
    } catch (error) {
        alert("تعذر نسخ الرابط");
    }

    document.body.removeChild(textarea);
}

function formatDate(dateValue) {
    if (!dateValue) {
        return "تاريخ غير متوفر";
    }

    const date = new Date(dateValue);

    return date.toLocaleString("ar", {
        year: "numeric",
        month: "long",
        day: "numeric",
        hour: "2-digit",
        minute: "2-digit"
    });
}

function sanitizeFileName(fileName) {
    return String(fileName)
        .replace(/[^\u0600-\u06FFa-zA-Z0-9._-]/g, "_")
        .replace(/_+/g, "_");
}

function makeUuid() {
    if (window.crypto && window.crypto.randomUUID) {
        return window.crypto.randomUUID();
    }

    return "xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx".replace(/[xy]/g, function (c) {
        const r = Math.random() * 16 | 0;
        const v = c === "x" ? r : (r & 0x3 | 0x8);
        return v.toString(16);
    });
}

function escapeHtml(text) {
    return String(text)
        .replace(/&/g, "&amp;")
        .replace(/</g, "&lt;")
        .replace(/>/g, "&gt;")
        .replace(/"/g, "&quot;")
        .replace(/'/g, "&#039;");
}

function escapeHtmlAttribute(text) {
    return String(text)
        .replace(/&/g, "&amp;")
        .replace(/"/g, "&quot;")
        .replace(/</g, "&lt;")
        .replace(/>/g, "&gt;")
        .replace(/'/g, "&#039;");
}
