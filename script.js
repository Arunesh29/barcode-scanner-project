// Global variables
let scannerActive = false;
let currentStream = null;
let products = JSON.parse(localStorage.getItem('products')) || [];
let scanCount = parseInt(localStorage.getItem('scanCount')) || 0;
let isScanning = false;
let scanInterval;

// DOM Elements
const video = document.getElementById('scanner-video');
const canvas = document.getElementById('qr-canvas');
const ctx = canvas.getContext('2d');
const startBtn = document.getElementById('start-scanner');
const stopBtn = document.getElementById('stop-scanner');
const captureBtn = document.getElementById('capture-btn');
const scanResult = document.getElementById('scan-result');
const lastCode = document.getElementById('last-code');
const totalScanned = document.getElementById('total-scanned');
const manualInput = document.getElementById('manual-input');
const manualAddBtn = document.getElementById('manual-add-btn');
const productList = document.getElementById('product-list');
const productForm = document.getElementById('add-product');
const exportBtn = document.getElementById('export-btn');
const importBtn = document.getElementById('import-btn');
const clearBtn = document.getElementById('clear-btn');
const importFile = document.getElementById('import-file');

// Product form elements
const productName = document.getElementById('product-name');
const productCategory = document.getElementById('product-category');
const productPrice = document.getElementById('product-price');
const productQuantity = document.getElementById('product-quantity');

// Modal elements
const productModal = new bootstrap.Modal(document.getElementById('productModal'));
const editForm = document.getElementById('edit-product-form');
const saveEditBtn = document.getElementById('save-edit-btn');

// Initialize
document.addEventListener('DOMContentLoaded', function() {
    updateScanCount();
    renderProducts();
    
    // Check for camera support
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
        showAlert('Camera not supported on this device/browser. Please use manual entry.', 'error');
        startBtn.disabled = true;
    }
});

// Start Scanner
startBtn.addEventListener('click', async function() {
    try {
        const constraints = {
            video: {
                facingMode: 'environment',
                width: { ideal: 1280 },
                height: { ideal: 720 }
            }
        };
        
        currentStream = await navigator.mediaDevices.getUserMedia(constraints);
        video.srcObject = currentStream;
        video.play();
        
        startBtn.disabled = true;
        stopBtn.disabled = false;
        captureBtn.disabled = false;
        scannerActive = true;
        
        showAlert('Scanner started. Point camera at barcode/QR code.', 'success');
        
        // Start scanning based on selected type
        const isQRCode = document.getElementById('qrcode').checked;
        if (isQRCode) {
            startQRCodeScanning();
        } else {
            startBarcodeScanning();
        }
        
    } catch (err) {
        console.error('Error accessing camera:', err);
        showAlert('Error accessing camera: ' + err.message, 'error');
    }
});

// Stop Scanner
stopBtn.addEventListener('click', function() {
    if (currentStream) {
        currentStream.getTracks().forEach(track => track.stop());
        currentStream = null;
    }
    
    video.srcObject = null;
    startBtn.disabled = false;
    stopBtn.disabled = true;
    captureBtn.disabled = true;
    scannerActive = false;
    isScanning = false;
    
    if (scanInterval) {
        clearInterval(scanInterval);
    }
    
    showAlert('Scanner stopped.', 'warning');
});

// QR Code Scanning
function startQRCodeScanning() {
    isScanning = true;
    scanInterval = setInterval(scanQRCode, 300);
}

function scanQRCode() {
    if (!scannerActive || !isScanning) return;
    
    canvas.width = video.videoWidth;
    canvas.height = video.videoHeight;
    
    ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
    
    try {
        const imageData = ctx.getImageData(0, 0, canvas.width, canvas.height);
        const code = jsQR(imageData.data, imageData.width, imageData.height);
        
        if (code) {
            handleScannedCode(code.data);
        }
    } catch (err) {
        console.error('QR Code scanning error:', err);
    }
}

// Barcode Scanning with Quagga
function startBarcodeScanning() {
    try {
        Quagga.init({
            inputStream: {
                name: "Live",
                type: "LiveStream",
                target: video,
                constraints: {
                    facingMode: "environment",
                    width: { min: 640, ideal: 1280, max: 1920 },
                    height: { min: 480, ideal: 720, max: 1080 }
                },
                area: {
                    top: "0%",
                    right: "0%",
                    left: "0%",
                    bottom: "0%"
                }
            },
            decoder: {
                readers: [
                    "code_128_reader",
                    "ean_reader",
                    "ean_8_reader",
                    "code_39_reader",
                    "upc_reader",
                    "upc_e_reader",
                    "i2of5_reader"
                ]
            },
            locate: true,
            numOfWorkers: 4
        }, function(err) {
            if (err) {
                console.error('Quagga initialization error:', err);
                showAlert('Barcode scanner initialization failed: ' + err.message, 'error');
                return;
            }
            
            Quagga.start();
            
            Quagga.onDetected(function(result) {
                if (result.codeResult && result.codeResult.code) {
                    handleScannedCode(result.codeResult.code);
                }
            });
        });
    } catch (err) {
        console.error('Barcode scanning error:', err);
        showAlert('Error in barcode scanning: ' + err.message, 'error');
    }
}

// Handle scanned codes
function handleScannedCode(code) {
    if (!code || code.trim() === '') return;
    
    // Prevent multiple scans of same code within 2 seconds
    if (lastCode.textContent === code && Date.now() - lastScanTime < 2000) {
        return;
    }
    
    lastScanTime = Date.now();
    lastCode.textContent = code;
    scanCount++;
    updateScanCount();
    
    showAlert(`Scanned: ${code}`, 'success');
    
    // Check if product already exists
    const existingProduct = products.find(p => p.barcode === code);
    
    if (existingProduct) {
        // Update quantity if exists
        existingProduct.quantity++;
        showAlert(`Product "${existingProduct.name}" already exists. Quantity increased to ${existingProduct.quantity}.`, 'info');
    } else {
        // Add new product
        productName.value = `Product ${code.substring(0, 6)}`;
        manualInput.value = code;
        showAlert(`New product detected: ${code}. Please fill details below.`, 'info');
    }
    
    saveToLocalStorage();
    renderProducts();
    
    // Visual feedback
    video.style.border = '3px solid #00ff00';
    setTimeout(() => {
        video.style.border = 'none';
    }, 500);
}

let lastScanTime = 0;

// Manual entry
manualAddBtn.addEventListener('click', function() {
    const code = manualInput.value.trim();
    if (code) {
        handleScannedCode(code);
        manualInput.value = '';
        productName.focus();
    }
});

manualInput.addEventListener('keypress', function(e) {
    if (e.key === 'Enter') {
        manualAddBtn.click();
    }
});

// Add product via form
productForm.addEventListener('click', function() {
    const code = lastCode.textContent;
    const name = productName.value.trim();
    const category = productCategory.value;
    const price = parseFloat(productPrice.value) || 0;
    const quantity = parseInt(productQuantity.value) || 1;
    
    if (code === 'None' || !name) {
        showAlert('Please scan a code or enter product name!', 'error');
        return;
    }
    
    const existingIndex = products.findIndex(p => p.barcode === code);
    
    if (existingIndex >= 0) {
        // Update existing product
        products[existingIndex] = {
            ...products[existingIndex],
            name,
            category,
            price,
            quantity: products[existingIndex].quantity + quantity
        };
        showAlert(`Product "${name}" updated successfully!`, 'success');
    } else {
        // Add new product
        const newProduct = {
            id: Date.now(),
            barcode: code,
            name,
            category,
            price,
            quantity,
            timestamp: new Date().toISOString()
        };
        
        products.push(newProduct);
        showAlert(`Product "${name}" added successfully!`, 'success');
    }
    
    // Clear form
    productName.value = '';
    productPrice.value = '';
    productQuantity.value = '1';
    lastCode.textContent = 'None';
    
    saveToLocalStorage();
    renderProducts();
});

// Render products table
function renderProducts() {
    productList.innerHTML = '';
    
    if (products.length === 0) {
        productList.innerHTML = `
            <tr>
                <td colspan="7" class="text-center py-4">
                    <div class="text-muted">
                        <i class="fas fa-box-open fa-2x mb-3"></i>
                        <p>No products scanned yet. Start scanning!</p>
                    </div>
                </td>
            </tr>
        `;
        return;
    }
    
    products.forEach((product, index) => {
        const row = document.createElement('tr');
        row.innerHTML = `
            <td>${index + 1}</td>
            <td><span class="badge bg-secondary">${product.barcode}</span></td>
            <td>${product.name}</td>
            <td><span class="badge bg-info">${product.category}</span></td>
            <td>$${product.price.toFixed(2)}</td>
            <td>
                <span class="badge ${product.quantity > 10 ? 'bg-success' : 'bg-warning'}">
                    ${product.quantity}
                </span>
            </td>
            <td>
                <button class="btn btn-sm btn-outline-primary edit-btn" data-id="${product.id}">
                    <i class="fas fa-edit"></i>
                </button>
                <button class="btn btn-sm btn-outline-danger delete-btn" data-id="${product.id}">
                    <i class="fas fa-trash"></i>
                </button>
            </td>
        `;
        productList.appendChild(row);
    });
    
    // Add event listeners for edit/delete buttons
    document.querySelectorAll('.edit-btn').forEach(btn => {
        btn.addEventListener('click', function() {
            const id = parseInt(this.dataset.id);
            editProduct(id);
        });
    });
    
    document.querySelectorAll('.delete-btn').forEach(btn => {
        btn.addEventListener('click', function() {
            const id = parseInt(this.dataset.id);
            deleteProduct(id);
        });
    });
}

// Edit product
function editProduct(id) {
    const product = products.find(p => p.id === id);
    if (!product) return;
    
    document.getElementById('edit-id').value = product.id;
    document.getElementById('edit-barcode').value = product.barcode;
    document.getElementById('edit-name').value = product.name;
    document.getElementById('edit-category').value = product.category;
    document.getElementById('edit-price').value = product.price;
    document.getElementById('edit-quantity').value = product.quantity;
    
    productModal.show();
}

saveEditBtn.addEventListener('click', function() {
    const id = parseInt(document.getElementById('edit-id').value);
    const productIndex = products.findIndex(p => p.id === id);
    
    if (productIndex >= 0) {
        products[productIndex] = {
            ...products[productIndex],
            name: document.getElementById('edit-name').value,
            category: document.getElementById('edit-category').value,
            price: parseFloat(document.getElementById('edit-price').value) || 0,
            quantity: parseInt(document.getElementById('edit-quantity').value) || 1
        };
        
        saveToLocalStorage();
        renderProducts();
        productModal.hide();
        showAlert('Product updated successfully!', 'success');
    }
});

// Delete product
function deleteProduct(id) {
    if (confirm('Are you sure you want to delete this product?')) {
        products = products.filter(p => p.id !== id);
        saveToLocalStorage();
        renderProducts();
        showAlert('Product deleted successfully!', 'warning');
    }
}

// Export to CSV
exportBtn.addEventListener('click', function() {
    if (products.length === 0) {
        showAlert('No products to export!', 'warning');
        return;
    }
    
    const headers = ['ID', 'Barcode', 'Product Name', 'Category', 'Price', 'Quantity', 'Date Added'];
    const csvData = products.map(p => [
        p.id,
        p.barcode,
        `"${p.name}"`,
        p.category,
        p.price,
        p.quantity,
        new Date(p.timestamp).toLocaleDateString()
    ]);
    
    const csvContent = [
        headers.join(','),
        ...csvData.map(row => row.join(','))
    ].join('\n');
    
    const blob = new Blob([csvContent], { type: 'text/csv' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `products_${new Date().toISOString().split('T')[0]}.csv`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
    
    showAlert('Products exported to CSV successfully!', 'success');
});

// Import from CSV
importBtn.addEventListener('click', function() {
    importFile.click();
});

importFile.addEventListener('change', function(e) {
    const file = e.target.files[0];
    if (!file) return;
    
    const reader = new FileReader();
    reader.onload = function(event) {
        try {
            const content = event.target.result;
            const lines = content.split('\n');
            const headers = lines[0].split(',').map(h => h.trim());
            
            const importedProducts = lines.slice(1)
                .filter(line => line.trim())
                .map(line => {
                    const values = line.split(',').map(v => v.trim().replace(/"/g, ''));
                    return {
                        id: Date.now() + Math.random(),
                        barcode: values[1] || 'N/A',
                        name: values[2] || 'Unknown',
                        category: values[3] || 'Other',
                        price: parseFloat(values[4]) || 0,
                        quantity: parseInt(values[5]) || 1,
                        timestamp: new Date().toISOString()
                    };
                });
            
            products.push(...importedProducts);
            saveToLocalStorage();
            renderProducts();
            showAlert(`${importedProducts.length} products imported successfully!`, 'success');
            
            importFile.value = '';
        } catch (err) {
            showAlert('Error importing CSV file: ' + err.message, 'error');
        }
    };
    
    reader.readAsText(file);
});

// Clear all products
clearBtn.addEventListener('click', function() {
    if (products.length === 0) {
        showAlert('No products to clear!', 'warning');
        return;
    }
    
    if (confirm('Are you sure you want to clear ALL products? This action cannot be undone.')) {
        products = [];
        scanCount = 0;
        saveToLocalStorage();
        updateScanCount();
        renderProducts();
        showAlert('All products cleared!', 'warning');
    }
});

// Capture image
captureBtn.addEventListener('click', function() {
    if (!scannerActive) return;
    
    canvas.width = video.videoWidth;
    canvas.height = video.videoHeight;
    ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
    
    const imageUrl = canvas.toDataURL('image/png');
    const a = document.createElement('a');
    a.href = imageUrl;
    a.download = `scan_capture_${new Date().getTime()}.png`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    
    showAlert('Image captured and downloaded!', 'success');
});

// Helper functions
function showAlert(message, type = 'info') {
    const types = {
        success: 'alert-success',
        error: 'alert-danger',
        warning: 'alert-warning',
        info: 'alert-info'
    };
    
    scanResult.className = `alert ${types[type] || types.info}`;
    scanResult.innerHTML = `<strong>${type.toUpperCase()}:</strong> ${message}`;
    
    // Auto-hide success messages after 3 seconds
    if (type === 'success') {
        setTimeout(() => {
            if (scanResult.innerHTML.includes(message)) {
                scanResult.className = 'alert alert-info';
                scanResult.innerHTML = '<strong>Status:</strong> Ready to scan';
            }
        }, 3000);
    }
}

function updateScanCount() {
    totalScanned.textContent = scanCount;
    localStorage.setItem('scanCount', scanCount);
}

function saveToLocalStorage() {
    localStorage.setItem('products', JSON.stringify(products));
}

// Code type selection
document.querySelectorAll('input[name="codeType"]').forEach(radio => {
    radio.addEventListener('change', function() {
        if (scannerActive) {
            stopBtn.click();
            setTimeout(() => {
                startBtn.click();
            }, 500);
        }
    });
});

// Keyboard shortcuts
document.addEventListener('keydown', function(e) {
    // Ctrl+S to start scanner
    if (e.ctrlKey && e.key === 's') {
        e.preventDefault();
        if (!startBtn.disabled) startBtn.click();
    }
    
    // Ctrl+E to stop scanner
    if (e.ctrlKey && e.key === 'e') {
        e.preventDefault();
        if (!stopBtn.disabled) stopBtn.click();
    }
    
    // Ctrl+A to add product
    if (e.ctrlKey && e.key === 'a') {
        e.preventDefault();
        productForm.click();
    }
    
    // Ctrl+E to export
    if (e.ctrlKey && e.key === 'x') {
        e.preventDefault();
        exportBtn.click();
    }
});

// Prevent form submission on Enter
document.addEventListener('keypress', function(e) {
    if (e.target.tagName !== 'TEXTAREA' && e.key === 'Enter') {
        e.preventDefault();
    }
});

// Add sample data button (for testing)
const sampleBtn = document.createElement('button');
sampleBtn.className = 'btn btn-outline-secondary btn-sm position-fixed';
sampleBtn.style.bottom = '20px';
sampleBtn.style.right = '20px';
sampleBtn.innerHTML = '<i class="fas fa-vial"></i> Add Sample Data';
sampleBtn.onclick = function() {
    const sampleProducts = [
        {
            id: Date.now() + 1,
            barcode: '9780201379624',
            name: 'JavaScript: The Definitive Guide',
            category: 'Books',
            price: 49.99,
            quantity: 5,
            timestamp: new Date().toISOString()
        },
        {
            id: Date.now() + 2,
            barcode: '885909950806',
            name: 'Wireless Mouse',
            category: 'Electronics',
            price: 24.99,
            quantity: 12,
            timestamp: new Date().toISOString()
        },
        {
            id: Date.now() + 3,
            barcode: '4006381333931',
            name: 'Organic Coffee Beans',
            category: 'Food',
            price: 15.99,
            quantity: 8,
            timestamp: new Date().toISOString()
        }
    ];
    
    products.push(...sampleProducts);
    saveToLocalStorage();
    renderProducts();
    showAlert('Sample products added!', 'success');
    
    this.remove();
};

document.body.appendChild(sampleBtn);