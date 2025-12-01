const { PDFDocument } = PDFLib;

// State
let currentTool = null;
let files = [];
let signaturePad = null;

// DOM Elements
const toolsGrid = document.getElementById('tools-grid');
const workspace = document.getElementById('workspace');
const currentToolTitle = document.getElementById('current-tool-title');
const dropZone = document.getElementById('drop-zone');
const fileInput = document.getElementById('file-input');
const fileList = document.getElementById('file-list');
const actionBtn = document.getElementById('action-btn');
const signatureArea = document.getElementById('signature-area');
const canvas = document.getElementById('signature-pad');

// Initialize Signature Pad
window.onload = () => {
    signaturePad = new SignaturePad(canvas, {
        backgroundColor: 'rgba(255, 255, 255, 0)' // Transparent
    });
};

function clearSignature() {
    signaturePad.clear();
}

// Navigation
function selectTool(tool) {
    currentTool = tool;
    toolsGrid.classList.add('hidden');
    workspace.classList.remove('hidden');

    // Reset state
    files = [];
    renderFileList();
    signatureArea.classList.add('hidden');

    // Update UI based on tool
    if (tool === 'merge') {
        currentToolTitle.textContent = 'Merge PDFs';
        actionBtn.textContent = 'Merge Files';
        fileInput.accept = '.pdf';
    } else if (tool === 'split') {
        currentToolTitle.textContent = 'Split PDF (Coming Soon)';
        actionBtn.textContent = 'Split PDF';
        fileInput.accept = '.pdf';
    } else if (tool === 'word2pdf') {
        currentToolTitle.textContent = 'Word to PDF';
        actionBtn.textContent = 'Convert to PDF';
        fileInput.accept = '.docx';
    } else if (tool === 'sign') {
        currentToolTitle.textContent = 'Sign PDF';
        actionBtn.textContent = 'Add Signature';
        fileInput.accept = '.pdf';
        signatureArea.classList.remove('hidden');
        // Resize canvas for better resolution
        const ratio = Math.max(window.devicePixelRatio || 1, 1);
        canvas.width = canvas.offsetWidth * ratio;
        canvas.height = canvas.offsetHeight * ratio;
        canvas.getContext("2d").scale(ratio, ratio);
    }
}

function showHome() {
    workspace.classList.add('hidden');
    toolsGrid.classList.remove('hidden');
    files = [];
}

// Drag & Drop
dropZone.addEventListener('dragover', (e) => {
    e.preventDefault();
    dropZone.classList.add('dragover');
});

dropZone.addEventListener('dragleave', () => {
    dropZone.classList.remove('dragover');
});

dropZone.addEventListener('drop', (e) => {
    e.preventDefault();
    dropZone.classList.remove('dragover');
    handleFiles(e.dataTransfer.files);
});

fileInput.addEventListener('change', (e) => {
    handleFiles(e.target.files);
});

function handleFiles(uploadedFiles) {
    for (const file of uploadedFiles) {
        // Basic validation
        if (currentTool === 'merge' && file.type !== 'application/pdf') {
            alert('Please upload PDF files only.');
            continue;
        }
        if (currentTool === 'word2pdf' && !file.name.endsWith('.docx')) {
            alert('Please upload .docx files only.');
            continue;
        }
        files.push(file);
    }
    renderFileList();
}

function renderFileList() {
    fileList.innerHTML = '';
    files.forEach((file, index) => {
        const item = document.createElement('div');
        item.className = 'file-item';
        item.innerHTML = `
            <span>${file.name} (${(file.size / 1024 / 1024).toFixed(2)} MB)</span>
            <button onclick="removeFile(${index})" style="background:none;border:none;color:#ef4444;cursor:pointer;">✕</button>
        `;
        fileList.appendChild(item);
    });

    // Enable button logic
    if (currentTool === 'merge') {
        actionBtn.disabled = files.length < 2;
    } else {
        actionBtn.disabled = files.length === 0;
    }
}

function removeFile(index) {
    files.splice(index, 1);
    renderFileList();
}

// Action Handler
actionBtn.addEventListener('click', async () => {
    if (currentTool === 'merge') {
        await mergePDFs();
    } else if (currentTool === 'word2pdf') {
        await convertWordToPDF();
    } else if (currentTool === 'sign') {
        await signPDF();
    } else {
        alert('This feature is coming soon!');
    }
});

// Logic: Merge PDFs
async function mergePDFs() {
    const btnText = actionBtn.textContent;
    actionBtn.textContent = 'Processing...';
    actionBtn.disabled = true;

    try {
        const mergedPdf = await PDFDocument.create();

        for (const file of files) {
            const arrayBuffer = await file.arrayBuffer();
            const pdf = await PDFDocument.load(arrayBuffer);
            const copiedPages = await mergedPdf.copyPages(pdf, pdf.getPageIndices());
            copiedPages.forEach((page) => mergedPdf.addPage(page));
        }

        const pdfBytes = await mergedPdf.save();
        download(pdfBytes, "merged-document.pdf", "application/pdf");

        alert('PDFs merged successfully!');
    } catch (error) {
        console.error(error);
        alert('An error occurred while merging.');
    } finally {
        actionBtn.textContent = btnText;
        actionBtn.disabled = false;
    }
}

// Logic: Word to PDF
async function convertWordToPDF() {
    const btnText = actionBtn.textContent;
    actionBtn.textContent = 'Converting...';
    actionBtn.disabled = true;

    try {
        const file = files[0];
        const arrayBuffer = await file.arrayBuffer();

        // 1. Convert Docx to HTML using Mammoth
        const result = await mammoth.convertToHtml({ arrayBuffer: arrayBuffer });
        const html = result.value;

        // 2. Create a temporary container
        const container = document.createElement('div');
        container.innerHTML = html;
        // Add basic styling to make it look like a document
        container.style.padding = '20px';
        container.style.fontFamily = 'Arial, sans-serif';
        container.style.lineHeight = '1.6';
        document.body.appendChild(container);

        // 3. Convert HTML to PDF using html2pdf
        const opt = {
            margin: 10,
            filename: file.name.replace('.docx', '.pdf'),
            image: { type: 'jpeg', quality: 0.98 },
            html2canvas: { scale: 2 },
            jsPDF: { unit: 'mm', format: 'a4', orientation: 'portrait' }
        };

        await html2pdf().set(opt).from(container).save();

        // Cleanup
        document.body.removeChild(container);
        alert('File converted successfully!');

    } catch (error) {
        console.error(error);
        alert('Error converting file. Make sure it is a valid .docx');
    } finally {
        actionBtn.textContent = btnText;
        actionBtn.disabled = false;
    }
}

// Logic: Sign PDF
async function signPDF() {
    if (signaturePad.isEmpty()) {
        alert("Please provide a signature first.");
        return;
    }

    const btnText = actionBtn.textContent;
    actionBtn.textContent = 'Signing...';
    actionBtn.disabled = true;

    try {
        const file = files[0];
        const arrayBuffer = await file.arrayBuffer();
        const pdfDoc = await PDFDocument.load(arrayBuffer);

        // Get signature as PNG
        const pngImageBytes = await fetch(signaturePad.toDataURL('image/png')).then(res => res.arrayBuffer());
        const pngImage = await pdfDoc.embedPng(pngImageBytes);

        // Get dimensions
        const pages = pdfDoc.getPages();
        const firstPage = pages[0];
        const { width, height } = firstPage.getSize();

        // Draw signature on the first page (bottom right by default for MVP)
        // Ideally we would let user place it, but for MVP we hardcode position
        const sigWidth = 150;
        const sigHeight = (pngImage.height / pngImage.width) * sigWidth;

        firstPage.drawImage(pngImage, {
            x: width - sigWidth - 50,
            y: 50,
            width: sigWidth,
            height: sigHeight,
        });

        const pdfBytes = await pdfDoc.save();
        download(pdfBytes, "signed-document.pdf", "application/pdf");

        alert('PDF signed successfully!');
    } catch (error) {
        console.error(error);
        alert('Error signing PDF.');
    } finally {
        actionBtn.textContent = btnText;
        actionBtn.disabled = false;
    }
}
