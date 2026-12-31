
const preset = document.getElementById("preset");
const customSettings = document.getElementById("customSettings");

const photoInput = document.getElementById("photoInput");
const signatureInput = document.getElementById("signatureInput");

const photoPreview = document.getElementById("photoPreview");
const signaturePreview = document.getElementById("signaturePreview");

const photoInfo = document.getElementById("photoInfo");
const signatureInfo = document.getElementById("signatureInfo");

const processBtn = document.getElementById("processBtn");
const statusMessage = document.getElementById("statusMessage");

const resultSection = document.getElementById("resultSection");
const resultPreview = document.getElementById("resultPreview");
const signatureResult = document.getElementById("signatureResult");

let photoFile = null;
let signatureFile = null;
let photoURL = null;
let signatureURL = null;
let processedPhotoURL = null;
let processedSignatureURL = null;

let photoBlob = null;
let signatureBlob = null;

const presets = {
    exam: {
        width: 3.5,
        height: 4.5,
        limit: 50
    },

    passport: {
        width: 3.5,
        height: 4.5,
        limit: 100
    },

    small: {
        width: 2,
        height: 2,
        limit: 30
    }
};

// Convert centimetres into pixels at 300 DPI
function cmToPixels(cm) {
    return Math.round((cm / 2.54) * 300);
}

// Get selected dimensions and file limit
function getSettings() {
    let width;
    let height;

    if (preset.value === "custom") {
        width = Number(document.getElementById("customWidth").value);
        height = Number(document.getElementById("customHeight").value);

        if (
            !Number.isFinite(width) ||
            !Number.isFinite(height) ||
            width <= 0 ||
            height <= 0 ||
            width > 15 ||
            height > 15
        ) {
            throw new Error("Enter valid custom dimensions between 0 and 15 cm.");
        }
    } else {
        const selected = presets[preset.value];
        width = selected.width;
        height = selected.height;
    }

    const limit = Number(document.getElementById("sizeLimit").value);

    if (!Number.isFinite(limit) || limit < 5 || limit > 10000) {
        throw new Error("File size limit must be between 5 KB and 10000 KB.");
    }

    return {
        width: cmToPixels(width),
        height: cmToPixels(height),
        limit: limit
    };
}

// Update dimension information
function updateSettings() {
    customSettings.classList.toggle(
        "hidden",
        preset.value !== "custom"
    );

    try {
        const settings = getSettings();

        document.getElementById("dimensionText").textContent =
            `${settings.width} × ${settings.height} pixels`;

        document.getElementById("limitText").textContent =
            `${settings.limit} KB`;
    } catch (error) {
        document.getElementById("dimensionText").textContent = "Invalid dimensions";
        document.getElementById("limitText").textContent = "Check settings";
    }
}

preset.addEventListener("change", updateSettings);
document.getElementById("customWidth").addEventListener("input", updateSettings);
document.getElementById("customHeight").addEventListener("input", updateSettings);
document.getElementById("sizeLimit").addEventListener("input", updateSettings);

// Load and validate image files
function loadImageFile(file, type) {
    if (!file) return;

    const allowedTypes = [
        "image/jpeg",
        "image/png",
        "image/webp"
    ];

    if (!allowedTypes.includes(file.type)) {
        alert("Please select a JPG, PNG or WebP image.");
        return;
    }

    if (file.size > 20 * 1024 * 1024) {
        alert("Please select an image smaller than 20 MB.");
        return;
    }

    const url = URL.createObjectURL(file);
    const image = new Image();

    image.onload = function () {
        if (type === "photo") {
            if (photoURL) URL.revokeObjectURL(photoURL);

            photoFile = file;
            photoURL = url;

            photoPreview.src = url;
            photoPreview.style.display = "block";

            photoInfo.textContent =
                `${file.name} | ${formatKB(file.size)} KB`;

            document.getElementById("faceGuide").classList.remove("hidden");

        } else {
            if (signatureURL) URL.revokeObjectURL(signatureURL);

            signatureFile = file;
            signatureURL = url;

            signaturePreview.src = url;
            signaturePreview.style.display = "block";

            signatureInfo.textContent =
                `${file.name} | ${formatKB(file.size)} KB`;
        }

        resultSection.classList.add("hidden");
        clearProcessedFiles();
        statusMessage.textContent = "";
    };

    image.onerror = function () {
        URL.revokeObjectURL(url);
        alert("Unable to read this image. Please choose another file.");
    };

    image.src = url;
}

photoInput.addEventListener("change", function () {
    loadImageFile(this.files[0], "photo");
});

signatureInput.addEventListener("change", function () {
    loadImageFile(this.files[0], "signature");
});

// Convert bytes to KB
function formatKB(bytes) {
    return (bytes / 1024).toFixed(2);
}

// Clear previous output URLs
function clearProcessedFiles() {
    if (processedPhotoURL) URL.revokeObjectURL(processedPhotoURL);
    if (processedSignatureURL) URL.revokeObjectURL(processedSignatureURL);

    processedPhotoURL = null;
    processedSignatureURL = null;
    photoBlob = null;
    signatureBlob = null;
}

// Load an image from a file
function createImage(file) {
    return new Promise((resolve, reject) => {
        const url = URL.createObjectURL(file);
        const image = new Image();

        image.onload = () => {
            URL.revokeObjectURL(url);
            resolve(image);
        };

        image.onerror = () => {
            URL.revokeObjectURL(url);
            reject(new Error("Could not load image."));
        };

        image.src = url;
    });
}

// Compress and resize an image
async function processImage(file, width, height, limitKB) {
    const image = await createImage(file);

    const canvas = document.createElement("canvas");
    const context = canvas.getContext("2d");

    canvas.width = width;
    canvas.height = height;

    // Fill white background, including transparent images
    context.fillStyle = "#ffffff";
    context.fillRect(0, 0, width, height);

    // Crop image to fill the required dimensions
    const scale = Math.max(
        width / image.width,
        height / image.height
    );

    const cropWidth = width / scale;
    const cropHeight = height / scale;

    const sourceX = (image.width - cropWidth) / 2;
    const sourceY = (image.height - cropHeight) / 2;

    context.drawImage(
        image,
        sourceX,
        sourceY,
        cropWidth,
        cropHeight,
        0,
        0,
        width,
        height
    );

    // Reduce JPEG quality until the file fits
    let quality = 0.92;
    const targetBytes = limitKB * 1024;

    for (let attempt = 0; attempt < 12; attempt++) {
        const blob = await new Promise(resolve => {
            canvas.toBlob(resolve, "image/jpeg", quality);
        });

        if (!blob) {
            throw new Error("Image processing failed.");
        }

        if (blob.size <= targetBytes) {
            return blob;
        }

        quality -= 0.07;

        if (quality < 0.15) break;
    }

    // Final attempt at lower quality
    const finalBlob = await new Promise(resolve => {
        canvas.toBlob(resolve, "image/jpeg", 0.1);
    });

    if (!finalBlob || finalBlob.size > targetBytes) {
        throw new Error(
            "Could not meet this file-size limit at the selected dimensions. Try a larger limit."
        );
    }

    return finalBlob;
}

// Process button
processBtn.addEventListener("click", async function () {
    if (!photoFile || !signatureFile) {
        alert("Please upload both a photo and a signature.");
        return;
    }

    let settings;

    try {
        settings = getSettings();
    } catch (error) {
        alert(error.message);
        return;
    }

    processBtn.disabled = true;
    statusMessage.textContent = "Processing your files. Please wait...";

    resultSection.classList.add("hidden");
    clearProcessedFiles();

    try {
        // Process photo using selected preset
        photoBlob = await processImage(
            photoFile,
            settings.width,
            settings.height,
            settings.limit
        );

        // Signature uses a separate fixed landscape size
        const signatureWidth = 600;
        const signatureHeight = 200;

        signatureBlob = await processImage(
            signatureFile,
            signatureWidth,
            signatureHeight,
            settings.limit
        );

        processedPhotoURL = URL.createObjectURL(photoBlob);
        processedSignatureURL = URL.createObjectURL(signatureBlob);

        resultPreview.src = processedPhotoURL;
        signatureResult.src = processedSignatureURL;

        resultInfo.textContent =
            `${settings.width} × ${settings.height} pixels | ${formatKB(photoBlob.size)} KB`;

        signatureResultInfo.textContent =
            `${signatureWidth} × ${signatureHeight} pixels | ${formatKB(signatureBlob.size)} KB`;

        resultSection.classList.remove("hidden");

        statusMessage.textContent =
            "Both files are ready! Download them below.";

    } catch (error) {
        statusMessage.textContent = error.message;
    } finally {
        processBtn.disabled = false;
    }
});

// Download helper
function downloadFile(blob, filename) {
    if (!blob) return;

    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");

    link.href = url;
    link.download = filename;

    document.body.appendChild(link);
    link.click();
    link.remove();

    setTimeout(() => URL.revokeObjectURL(url), 1000);
}

// Download photo
document.getElementById("downloadPhotoBtn").addEventListener("click", function () {
    downloadFile(photoBlob, "form-photo.jpg");
});

// Download signature
document.getElementById("downloadSignatureBtn").addEventListener("click", function () {
    downloadFile(signatureBlob, "form-signature.jpg");
});

// Initial settings
updateSettings();
