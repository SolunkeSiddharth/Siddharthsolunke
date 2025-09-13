// Farm Records App with IndexedDB - Updated Version with DD/MM/YYYY Date Format
class FarmRecordsApp {
    constructor() {
        this.db = null;
        this.currentApplications = [];
        this.selectedImages = [];
        this.init();
    }

    // Initialize Database
    init() {
        // Setup Dexie database
        this.db = new Dexie('FarmRecordsDB');
        this.db.version(1).stores({
            farms: '++id, name, location, area, soilType, createdAt',
            crops: '++id, farmId, name, variety, plantingDate, harvestDate, area, createdAt',
            applications: '++id, farmId, cropId, type, product, quantity, unit, date, notes, images, createdAt'
        });

        this.setupEventListeners();
        this.loadDashboardData();
    }

    // Format date to DD/MM/YYYY - NEW METHOD
    formatDate(date) {
        if (!date) return '';
        const d = new Date(date);
        const day = d.getDate().toString().padStart(2, '0');
        const month = (d.getMonth() + 1).toString().padStart(2, '0');
        const year = d.getFullYear();
        return `${day}/${month}/${year}`;
    }

    // Setup Event Listeners
    setupEventListeners() {
        // Navigation
        document.querySelectorAll('.nav-btn').forEach(btn => {
            btn.addEventListener('click', (e) => {
                const section = e.target.closest('.nav-btn').dataset.section;
                this.switchSection(section);
            });
        });

        // Add button
        document.getElementById('addBtn').addEventListener('click', () => {
            this.showModal('addModal');
        });

        // Add options
        document.querySelectorAll('.option-btn').forEach(btn => {
            btn.addEventListener('click', (e) => {
                const type = e.target.closest('.option-btn').dataset.type;
                this.hideModal('addModal');
                this.showAddForm(type);
            });
        });

        // Modal close buttons
        document.querySelectorAll('.modal-close, [data-dismiss="modal"]').forEach(btn => {
            btn.addEventListener('click', (e) => {
                const modal = e.target.closest('.modal');
                this.hideModal(modal.id);
            });
        });

        // Forms
        document.getElementById('farmForm').addEventListener('submit', (e) => {
            e.preventDefault();
            this.saveFarm();
        });

        document.getElementById('cropForm').addEventListener('submit', (e) => {
            e.preventDefault();
            this.saveCrop();
        });

        document.getElementById('applicationForm').addEventListener('submit', (e) => {
            e.preventDefault();
            this.saveApplication();
        });

        // Image input
        document.getElementById('applicationImages').addEventListener('change', (e) => {
            this.handleImageSelection(e.target.files);
        });

        // Farm selection for crops
        document.getElementById('cropFarm').addEventListener('change', (e) => {
            this.loadCropsForFarm(e.target.value, 'applicationCrop');
        });

        document.getElementById('applicationFarm').addEventListener('change', (e) => {
            this.loadCropsForFarm(e.target.value, 'applicationCrop');
        });

        // Filters
        document.getElementById('applicationFilter').addEventListener('change', () => {
            this.loadApplications();
        });

        document.getElementById('recordsFilter').addEventListener('change', () => {
            this.loadRecords();
        });

        document.getElementById('yearFilter').addEventListener('change', () => {
            this.loadHistory();
        });

        // Close modals when clicking backdrop
        document.querySelectorAll('.modal').forEach(modal => {
            modal.addEventListener('click', (e) => {
                if (e.target === modal) {
                    this.hideModal(modal.id);
                }
            });
        });
    }

    // Navigation
    switchSection(sectionId) {
        // Update nav buttons
        document.querySelectorAll('.nav-btn').forEach(btn => {
            btn.classList.remove('active');
        });
        document.querySelector(`[data-section="${sectionId}"]`).classList.add('active');

        // Update sections
        document.querySelectorAll('.section').forEach(section => {
            section.classList.remove('active');
        });
        document.getElementById(sectionId).classList.add('active');

        // Load section data
        switch(sectionId) {
            case 'dashboard':
                this.loadDashboardData();
                break;
            case 'applications':
                this.loadApplications();
                break;
            case 'records':
                this.loadRecords();
                break;
            case 'history':
                this.loadHistory();
                break;
        }
    }

    // Modal Management
    showModal(modalId) {
        const modal = document.getElementById(modalId);
        modal.classList.add('show');
        document.body.style.overflow = 'hidden';

        // Ensure modal content is scrollable and fits screen
        const modalContent = modal.querySelector('.modal-content');
        if (modalContent) {
            modalContent.scrollTop = 0;
        }
    }

    hideModal(modalId) {
        document.getElementById(modalId).classList.remove('show');
        document.body.style.overflow = '';

        // Reset forms
        const modal = document.getElementById(modalId);
        const form = modal.querySelector('form');
        if (form) {
            form.reset();
            this.selectedImages = [];
            this.updateImagePreview();
        }
    }

    showAddForm(type) {
        switch(type) {
            case 'farm':
                this.showModal('farmModal');
                break;
            case 'crop':
                this.loadFarms('cropFarm');
                this.showModal('cropModal');
                break;
            case 'application':
                this.loadFarms('applicationFarm');
                this.showModal('applicationModal');
                break;
        }
    }

    // Image Handling - Updated to 300KB compression
    async handleImageSelection(files) {
        if (files.length > 4) {
            this.showMessage('Maximum 4 images allowed', 'error');
            return;
        }

        this.showLoading(true);
        this.selectedImages = [];

        const compressionPromises = Array.from(files).map(file => this.compressImage(file));

        try {
            this.selectedImages = await Promise.all(compressionPromises);
            this.updateImagePreview();
            this.updateCompressionStatus();
        } catch (error) {
            this.showMessage('Error processing images', 'error');
        } finally {
            this.showLoading(false);
        }
    }

    async compressImage(file) {
        return new Promise((resolve) => {
            const canvas = document.createElement('canvas');
            const ctx = canvas.getContext('2d');
            const img = new Image();

            img.onload = () => {
                const maxWidth = 1200;  // Increased for 300KB target
                const maxHeight = 1200;
                const targetSize = 300 * 1024; // 300KB target

                let { width, height } = img;

                // Resize if necessary
                if (width > maxWidth || height > maxHeight) {
                    if (width > height) {
                        height = (height * maxWidth) / width;
                        width = maxWidth;
                    } else {
                        width = (width * maxHeight) / height;
                        height = maxHeight;
                    }
                }

                canvas.width = width;
                canvas.height = height;
                ctx.drawImage(img, 0, 0, width, height);

                // Compress to target size
                let quality = 0.95;  // Start with higher quality for 300KB
                const tryCompress = (q) => {
                    canvas.toBlob((blob) => {
                        if (blob.size <= targetSize || q <= 0.1) {
                            resolve({
                                blob: blob,
                                originalSize: file.size,
                                compressedSize: blob.size,
                                name: file.name
                            });
                        } else {
                            tryCompress(q - 0.1);
                        }
                    }, 'image/jpeg', q);
                };

                tryCompress(quality);
            };

            img.src = URL.createObjectURL(file);
        });
    }

    updateImagePreview() {
        const preview = document.getElementById('imagePreview');
        preview.innerHTML = '';

        this.selectedImages.forEach((imageData, index) => {
            const div = document.createElement('div');
            div.className = 'preview-image';

            const img = document.createElement('img');
            img.src = URL.createObjectURL(imageData.blob);

            const removeBtn = document.createElement('button');
            removeBtn.className = 'remove-btn';
            removeBtn.textContent = '×';
            removeBtn.onclick = () => this.removeImage(index);

            div.appendChild(img);
            div.appendChild(removeBtn);
            preview.appendChild(div);
        });
    }

    removeImage(index) {
        this.selectedImages.splice(index, 1);
        this.updateImagePreview();
        this.updateCompressionStatus();
    }

    updateCompressionStatus() {
        const status = document.getElementById('compressionStatus');
        if (this.selectedImages.length > 0) {
            const totalOriginal = this.selectedImages.reduce((sum, img) => sum + img.originalSize, 0);
            const totalCompressed = this.selectedImages.reduce((sum, img) => sum + img.compressedSize, 0);
            const savings = ((totalOriginal - totalCompressed) / totalOriginal * 100).toFixed(1);

            status.textContent = `${this.selectedImages.length} images compressed: ${this.formatBytes(totalOriginal)} → ${this.formatBytes(totalCompressed)} (${savings}% savings)`;
        } else {
            status.textContent = '';
        }
    }

    formatBytes(bytes) {
        if (bytes === 0) return '0 Bytes';
        const k = 1024;
        const sizes = ['Bytes', 'KB', 'MB'];
        const i = Math.floor(Math.log(bytes) / Math.log(k));
        return parseFloat((bytes / Math.pow(k, i)).toFixed(2)) + ' ' + sizes[i];
    }

    // Database Operations
    async saveFarm() {
        try {
            this.showLoading(true);

            const farm = {
                name: document.getElementById('farmName').value,
                location: document.getElementById('farmLocation').value,
                area: parseFloat(document.getElementById('farmArea').value),
                soilType: document.getElementById('farmSoilType').value,
                createdAt: new Date()
            };

            await this.db.farms.add(farm);
            this.hideModal('farmModal');
            this.showMessage('Farm added successfully!');
            this.loadDashboardData();
        } catch (error) {
            this.showMessage('Error saving farm', 'error');
        } finally {
            this.showLoading(false);
        }
    }

    async saveCrop() {
        try {
            this.showLoading(true);

            const crop = {
                farmId: parseInt(document.getElementById('cropFarm').value),
                name: document.getElementById('cropName').value,
                variety: document.getElementById('cropVariety').value,
                plantingDate: document.getElementById('cropPlantingDate').value,
                harvestDate: document.getElementById('cropHarvestDate').value,
                area: parseFloat(document.getElementById('cropArea').value),
                createdAt: new Date()
            };

            await this.db.crops.add(crop);
            this.hideModal('cropModal');
            this.showMessage('Crop added successfully!');
            this.loadDashboardData();
        } catch (error) {
            this.showMessage('Error saving crop', 'error');
        } finally {
            this.showLoading(false);
        }
    }

    async saveApplication() {
        try {
            this.showLoading(true);

            // Convert image blobs to base64 for storage
            const imageData = await Promise.all(
                this.selectedImages.map(async (imgData) => {
                    return new Promise((resolve) => {
                        const reader = new FileReader();
                        reader.onload = () => resolve({
                            data: reader.result,
                            size: imgData.compressedSize,
                            name: imgData.name
                        });
                        reader.readAsDataURL(imgData.blob);
                    });
                })
            );

            const application = {
                farmId: parseInt(document.getElementById('applicationFarm').value),
                cropId: parseInt(document.getElementById('applicationCrop').value),
                type: document.getElementById('applicationType').value,
                product: document.getElementById('applicationProduct').value,
                quantity: parseFloat(document.getElementById('applicationQuantity').value) || 0,
                unit: document.getElementById('applicationUnit').value,
                date: document.getElementById('applicationDate').value,
                notes: document.getElementById('applicationNotes').value,
                images: imageData,
                createdAt: new Date()
            };

            await this.db.applications.add(application);
            this.hideModal('applicationModal');
            this.showMessage('Application saved successfully!');
            this.loadDashboardData();
            this.loadApplications();
        } catch (error) {
            this.showMessage('Error saving application', 'error');
        } finally {
            this.showLoading(false);
        }
    }

    // Delete Functions
    async deleteFarm(farmId) {
        if (!confirm('Are you sure you want to delete this farm? This will also delete all associated crops and applications.')) {
            return;
        }

        try {
            this.showLoading(true);

            // First, get all crops for this farm
            const crops = await this.db.crops.where('farmId').equals(farmId).toArray();
            const cropIds = crops.map(crop => crop.id);

            // Delete all applications for these crops
            for (const cropId of cropIds) {
                await this.db.applications.where('cropId').equals(cropId).delete();
            }

            // Delete all crops for this farm
            await this.db.crops.where('farmId').equals(farmId).delete();

            // Finally, delete the farm
            await this.db.farms.delete(farmId);

            this.showMessage('Farm and all associated data deleted successfully!');
            this.loadDashboardData();
            this.loadRecords();
        } catch (error) {
            this.showMessage('Error deleting farm', 'error');
        } finally {
            this.showLoading(false);
        }
    }

    async deleteCrop(cropId) {
        if (!confirm('Are you sure you want to delete this crop? This will also delete all associated applications.')) {
            return;
        }

        try {
            this.showLoading(true);

            // Delete all applications for this crop
            await this.db.applications.where('cropId').equals(cropId).delete();

            // Delete the crop
            await this.db.crops.delete(cropId);

            this.showMessage('Crop and all associated applications deleted successfully!');
            this.loadDashboardData();
            this.loadRecords();
        } catch (error) {
            this.showMessage('Error deleting crop', 'error');
        } finally {
            this.showLoading(false);
        }
    }

    // Data Loading
    async loadDashboardData() {
        try {
            const [farms, crops, applications] = await Promise.all([
                this.db.farms.toArray(),
                this.db.crops.toArray(),
                this.db.applications.toArray()
            ]);

            // Update stats
            document.getElementById('totalFarms').textContent = farms.length;
            document.getElementById('totalCrops').textContent = crops.length;
            document.getElementById('totalApplications').textContent = applications.length;

            // This month applications
            const thisMonth = new Date();
            thisMonth.setDate(1);
            const thisMonthApps = applications.filter(app => 
                new Date(app.date) >= thisMonth
            ).length;
            document.getElementById('thisMonthApps').textContent = thisMonthApps;

            // Recent applications
            const recentApps = applications
                .sort((a, b) => new Date(b.date) - new Date(a.date))
                .slice(0, 3);

            await this.displayApplications(recentApps, 'recentApplications');
        } catch (error) {
            console.error('Error loading dashboard data:', error);
        }
    }

    async loadApplications() {
        try {
            const filter = document.getElementById('applicationFilter').value;
            let applications = await this.db.applications.orderBy('date').reverse().toArray();

            // Apply filter
            const now = new Date();
            switch(filter) {
                case 'thisWeek':
                    const weekAgo = new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000);
                    applications = applications.filter(app => new Date(app.date) >= weekAgo);
                    break;
                case 'thisMonth':
                    const monthStart = new Date(now.getFullYear(), now.getMonth(), 1);
                    applications = applications.filter(app => new Date(app.date) >= monthStart);
                    break;
            }

            await this.displayApplications(applications, 'applicationsList');
        } catch (error) {
            console.error('Error loading applications:', error);
        }
    }

    async loadRecords() {
        try {
            const filter = document.getElementById('recordsFilter').value;
            let records = [];

            switch(filter) {
                case 'applications':
                    records = await this.db.applications.orderBy('createdAt').reverse().toArray();
                    records = records.map(r => ({...r, type: 'application'}));
                    break;
                case 'farms':
                    records = await this.db.farms.orderBy('createdAt').reverse().toArray();
                    records = records.map(r => ({...r, type: 'farm'}));
                    break;
                case 'crops':
                    records = await this.db.crops.orderBy('createdAt').reverse().toArray();
                    records = records.map(r => ({...r, type: 'crop'}));
                    break;
                default:
                    const [farms, crops, applications] = await Promise.all([
                        this.db.farms.toArray(),
                        this.db.crops.toArray(),
                        this.db.applications.toArray()
                    ]);
                    records = [
                        ...farms.map(r => ({...r, type: 'farm'})),
                        ...crops.map(r => ({...r, type: 'crop'})),
                        ...applications.map(r => ({...r, type: 'application'}))
                    ].sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));
            }

            this.displayRecords(records);
        } catch (error) {
            console.error('Error loading records:', error);
        }
    }

    async loadHistory() {
        try {
            const year = document.getElementById('yearFilter').value;
            let applications = await this.db.applications.orderBy('date').reverse().toArray();

            if (year !== 'all') {
                applications = applications.filter(app => 
                    new Date(app.date).getFullYear() === parseInt(year)
                );
            }

            await this.displayApplications(applications, 'historyList');
        } catch (error) {
            console.error('Error loading history:', error);
        }
    }

    async loadFarms(selectId) {
        try {
            const farms = await this.db.farms.toArray();
            const select = document.getElementById(selectId);
            select.innerHTML = '<option value="">Select farm</option>';

            farms.forEach(farm => {
                const option = document.createElement('option');
                option.value = farm.id;
                option.textContent = `${farm.name} (${farm.location})`;
                select.appendChild(option);
            });
        } catch (error) {
            console.error('Error loading farms:', error);
        }
    }

    async loadCropsForFarm(farmId, selectId) {
        try {
            const select = document.getElementById(selectId);
            select.innerHTML = '<option value="">Select crop</option>';

            if (!farmId) return;

            const crops = await this.db.crops.where('farmId').equals(parseInt(farmId)).toArray();

            crops.forEach(crop => {
                const option = document.createElement('option');
                option.value = crop.id;
                option.textContent = `${crop.name}${crop.variety ? ' (' + crop.variety + ')' : ''}`;
                select.appendChild(option);
            });
        } catch (error) {
            console.error('Error loading crops:', error);
        }
    }

    // Display Functions - UPDATED with DD/MM/YYYY date format
    async displayApplications(applications, containerId) {
        const container = document.getElementById(containerId);

        if (applications.length === 0) {
            container.innerHTML = '<div class="empty-state"><p>No applications found.</p></div>';
            return;
        }

        const [farms, crops] = await Promise.all([
            this.db.farms.toArray(),
            this.db.crops.toArray()
        ]);

        const farmsMap = new Map(farms.map(f => [f.id, f]));
        const cropsMap = new Map(crops.map(c => [c.id, c]));

        container.innerHTML = applications.map(app => {
            const farm = farmsMap.get(app.farmId);
            const crop = cropsMap.get(app.cropId);
            const date = this.formatDate(app.date); // Updated to use DD/MM/YYYY format

            return `
                <div class="application-item" data-app-id="${app.id}" onclick="window.app.showApplicationDetails(${app.id})">
                    <div class="application-header">
                        <div class="application-title">${app.type} - ${app.product}</div>
                        <div class="application-date">${date}</div>
                    </div>
                    <div class="application-meta">
                        <span class="meta-tag">🏡 ${farm ? farm.name : 'Unknown Farm'}</span>
                        <span class="meta-tag">🌾 ${crop ? crop.name : 'Unknown Crop'}</span>
                        ${app.quantity ? `<span class="meta-tag">${app.quantity} ${app.unit || ''}</span>` : ''}
                    </div>
                    ${app.images && app.images.length > 0 ? `
                        <div class="application-images">
                            ${app.images.slice(0, 3).map(img => `
                                <img src="${img.data}" alt="Application image" class="application-image">
                            `).join('')}
                            ${app.images.length > 3 ? `<div class="more-images">+${app.images.length - 3}</div>` : ''}
                        </div>
                    ` : ''}
                    ${app.notes ? `<div class="application-notes">${app.notes}</div>` : ''}
                </div>
            `;
        }).join('');
    }

    displayRecords(records) {
        const container = document.getElementById('recordsList');

        if (records.length === 0) {
            container.innerHTML = '<div class="empty-state"><p>No records found.</p></div>';
            return;
        }

        container.innerHTML = records.map(record => {
            const date = this.formatDate(record.createdAt); // Updated to use DD/MM/YYYY format
            const typeIcon = {
                farm: '🏡',
                crop: '🌾',
                application: '🌱'
            }[record.type];

            // Add click handler for application records and delete buttons for farms/crops
            let clickHandler = '';
            let deleteButton = '';

            if (record.type === 'application') {
                clickHandler = `onclick="window.app.showApplicationDetails(${record.id})"`;
            } else if (record.type === 'farm') {
                deleteButton = `<button class="delete-btn" onclick="event.stopPropagation(); window.app.deleteFarm(${record.id})" title="Delete Farm">🗑️</button>`;
            } else if (record.type === 'crop') {
                deleteButton = `<button class="delete-btn" onclick="event.stopPropagation(); window.app.deleteCrop(${record.id})" title="Delete Crop">🗑️</button>`;
            }

            return `
                <div class="record-item" ${clickHandler}>
                    <div class="application-header">
                        <div class="application-title">${typeIcon} ${record.name || record.product || 'Record'}</div>
                        <div class="record-actions">
                            <div class="application-date">${date}</div>
                            ${deleteButton}
                        </div>
                    </div>
                    <div class="application-meta">
                        <span class="meta-tag">${record.type}</span>
                        ${record.location ? `<span class="meta-tag">📍 ${record.location}</span>` : ''}
                        ${record.area ? `<span class="meta-tag">📏 ${record.area} acres</span>` : ''}
                        ${record.type === 'application' ? '<span class="meta-tag">👆 Tap for details</span>' : ''}
                    </div>
                </div>
            `;
        }).join('');
    }

    async showApplicationDetails(applicationId) {
        try {
            const application = await this.db.applications.get(applicationId);
            if (!application) return;

            const [farm, crop] = await Promise.all([
                this.db.farms.get(application.farmId),
                this.db.crops.get(application.cropId)
            ]);

            const detailsHTML = `
                <div class="detail-section">
                    <h4>Application Details</h4>
                    <div class="detail-grid">
                        <div class="detail-item">
                            <span class="detail-label">Type</span>
                            <span class="detail-value">${application.type}</span>
                        </div>
                        <div class="detail-item">
                            <span class="detail-label">Product/Method</span>
                            <span class="detail-value">${application.product}</span>
                        </div>
                        <div class="detail-item">
                            <span class="detail-label">Date</span>
                            <span class="detail-value">${this.formatDate(application.date)}</span>
                        </div>
                        <div class="detail-item">
                            <span class="detail-label">Farm</span>
                            <span class="detail-value">${farm ? farm.name : 'Unknown'}</span>
                        </div>
                        <div class="detail-item">
                            <span class="detail-label">Crop</span>
                            <span class="detail-value">${crop ? crop.name : 'Unknown'}</span>
                        </div>
                        ${application.quantity ? `
                            <div class="detail-item">
                                <span class="detail-label">Quantity</span>
                                <span class="detail-value">${application.quantity} ${application.unit || ''}</span>
                            </div>
                        ` : ''}
                    </div>
                </div>

                ${application.images && application.images.length > 0 ? `
                    <div class="detail-section">
                        <h4>Images (${application.images.length})</h4>
                        <div class="detail-images">
                            ${application.images.map(img => `
                                <img src="${img.data}" alt="Application image" class="detail-image" onclick="window.app.showImageFullscreen('${img.data}')">
                            `).join('')}
                        </div>
                    </div>
                ` : ''}

                ${application.notes ? `
                    <div class="detail-section">
                        <h4>Notes</h4>
                        <div class="detail-notes">${application.notes}</div>
                    </div>
                ` : ''}
            `;

            document.getElementById('applicationDetails').innerHTML = detailsHTML;

            // Set up delete button
            document.getElementById('deleteApplicationBtn').onclick = () => {
                this.deleteApplication(applicationId);
            };

            this.showModal('applicationDetailsModal');
        } catch (error) {
            this.showMessage('Error loading application details', 'error');
        }
    }

    showImageFullscreen(imageSrc) {
        const overlay = document.createElement('div');
        overlay.style.cssText = `
            position: fixed;
            top: 0;
            left: 0;
            width: 100%;
            height: 100%;
            background: rgba(0,0,0,0.9);
            display: flex;
            align-items: center;
            justify-content: center;
            z-index: 4000;
            cursor: pointer;
        `;

        const img = document.createElement('img');
        img.src = imageSrc;
        img.style.cssText = `
            max-width: 90%;
            max-height: 90%;
            object-fit: contain;
        `;

        overlay.appendChild(img);
        document.body.appendChild(overlay);

        overlay.onclick = () => {
            document.body.removeChild(overlay);
        };
    }

    async deleteApplication(applicationId) {
        if (!confirm('Are you sure you want to delete this application?')) return;

        try {
            this.showLoading(true);
            await this.db.applications.delete(applicationId);
            this.hideModal('applicationDetailsModal');
            this.showMessage('Application deleted successfully!');
            this.loadDashboardData();
            this.loadApplications();
            this.loadRecords();
        } catch (error) {
            this.showMessage('Error deleting application', 'error');
        } finally {
            this.showLoading(false);
        }
    }

    // Utility Functions
    showLoading(show) {
        const spinner = document.getElementById('loadingSpinner');
        if (show) {
            spinner.classList.add('show');
        } else {
            spinner.classList.remove('show');
        }
    }

    showMessage(message, type = 'success') {
        const container = document.getElementById('messageContainer');
        const messageEl = document.createElement('div');
        messageEl.className = `message ${type}`;
        messageEl.textContent = message;

        container.appendChild(messageEl);

        setTimeout(() => {
            messageEl.classList.add('show');
        }, 100);

        setTimeout(() => {
            messageEl.classList.remove('show');
            setTimeout(() => {
                if (container.contains(messageEl)) {
                    container.removeChild(messageEl);
                }
            }, 300);
        }, 3000);
    }
}

// Initialize app when DOM is loaded
document.addEventListener('DOMContentLoaded', () => {
    window.app = new FarmRecordsApp();
});