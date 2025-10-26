document.addEventListener('DOMContentLoaded', () => {
    // DOM elements
    const startBtn = document.getElementById('start-btn');
    const stopBtn = document.getElementById('stop-btn');
    const clearBtn = document.getElementById('clear-btn');
    const copyBtn = document.getElementById('copy-btn');
    const saveBtn = document.getElementById('save-btn');
    const languageSelect = document.getElementById('language-select');
    const statusText = document.getElementById('status-text');
    const textOutput = document.getElementById('text-output');
    const container = document.querySelector('.container');
    const savedList = document.getElementById('saved-list');

    // Check if browser supports Speech Recognition
    if (!('webkitSpeechRecognition' in window) && !('SpeechRecognition' in window)) {
        alert('Your browser does not support Speech Recognition. Please use Chrome, Edge, or Safari.');
        startBtn.disabled = true;
        statusText.textContent = 'Speech recognition not supported in this browser';
        return;
    }

    // Initialize speech recognition
    const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
    const recognition = new SpeechRecognition();
    
    // Set initial properties with improved accuracy settings
    recognition.continuous = true;
    recognition.interimResults = true;
    recognition.maxAlternatives = 3; // Get multiple alternatives for better accuracy
    recognition.lang = languageSelect.value;

    // Variables
    let isRecording = false;
    
    // Event listeners
    startBtn.addEventListener('click', startRecording);
    stopBtn.addEventListener('click', stopRecording);
    clearBtn.addEventListener('click', clearText);
    copyBtn.addEventListener('click', copyText);
    saveBtn.addEventListener('click', saveToS3);
    languageSelect.addEventListener('change', changeLanguage);
    
    // Make text output editable when clicked
    textOutput.addEventListener('click', function() {
        if (!isRecording) {
            this.readOnly = false;
            this.focus();
        }
    });
    
    // Return to readonly when focus is lost
    textOutput.addEventListener('blur', function() {
        this.readOnly = true;
    });
    
    // Load saved transcriptions on page load
    loadSavedTranscriptions();

    // Functions
    function startRecording() {
        try {
            recognition.start();
            isRecording = true;
            updateUI();
        } catch (error) {
            console.error('Error starting recognition:', error);
            statusText.textContent = 'Error starting recognition. Please try again.';
        }
    }

    function stopRecording() {
        try {
            recognition.stop();
            isRecording = false;
            updateUI();
        } catch (error) {
            console.error('Error stopping recognition:', error);
        }
    }

    function clearText() {
        textOutput.value = '';
    }

    function copyText() {
        if (textOutput.value) {
            textOutput.select();
            document.execCommand('copy');
            // For modern browsers
            if (navigator.clipboard) {
                navigator.clipboard.writeText(textOutput.value)
                    .then(() => {
                        statusText.textContent = 'Text copied to clipboard!';
                        setTimeout(() => {
                            statusText.textContent = isRecording ? 'Recording...' : 'Ready to record';
                        }, 2000);
                    })
                    .catch(err => {
                        console.error('Failed to copy text: ', err);
                    });
            }
        }
    }
    
    // S3 Integration Functions
    async function saveToS3() {
        if (!textOutput.value.trim()) {
            statusText.textContent = 'Nothing to save!';
            return;
        }
        
        try {
            statusText.textContent = 'Saving to S3...';
            
            const response = await fetch('/api/save', {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json'
                },
                body: JSON.stringify({
                    text: textOutput.value,
                    language: languageSelect.value
                })
            });
            
            const data = await response.json();
            
            if (response.ok) {
                statusText.textContent = 'Saved to S3 successfully!';
                loadSavedTranscriptions(); // Refresh the list
            } else {
                throw new Error(data.message || 'Failed to save to S3');
            }
        } catch (error) {
            console.error('Error saving to S3:', error);
            statusText.textContent = `Error: ${error.message}`;
        }
        
        setTimeout(() => {
            statusText.textContent = isRecording ? 'Recording...' : 'Ready to record';
        }, 2000);
    }
    
    async function loadSavedTranscriptions() {
        try {
            const response = await fetch('/api/transcriptions');
            const data = await response.json();
            
            if (response.ok) {
                if (data.transcriptions && data.transcriptions.length > 0) {
                    savedList.innerHTML = '';
                    
                    data.transcriptions.forEach(item => {
                        const li = document.createElement('li');
                        li.innerHTML = `
                            <div class="saved-item">
                                <span class="filename">${item.filename}</span>
                                <span class="date">${new Date(item.lastModified).toLocaleString()}</span>
                                <a href="${item.url}" class="view-btn" target="_blank">View</a>
                            </div>
                        `;
                        savedList.appendChild(li);
                    });
                } else {
                    savedList.innerHTML = '<li class="no-items">No saved transcriptions found</li>';
                }
            } else {
                throw new Error(data.message || 'Failed to load transcriptions');
            }
        } catch (error) {
            console.error('Error loading transcriptions:', error);
            savedList.innerHTML = `<li class="error">Error: ${error.message}</li>`;
        }
    }

    function changeLanguage() {
        recognition.lang = languageSelect.value;
        if (isRecording) {
            stopRecording();
            startRecording();
        }
    }

    function updateUI() {
        if (isRecording) {
            startBtn.disabled = true;
            stopBtn.disabled = false;
            statusText.textContent = 'Recording...';
            container.classList.add('recording');
        } else {
            startBtn.disabled = false;
            stopBtn.disabled = true;
            statusText.textContent = 'Ready to record';
            container.classList.remove('recording');
        }
    }

    // Speech recognition events
    recognition.onstart = () => {
        console.log('Speech recognition started');
    };

    recognition.onresult = (event) => {
        let interimTranscript = '';
        let finalTranscript = '';

        for (let i = event.resultIndex; i < event.results.length; i++) {
            // Get the most accurate alternative
            let bestTranscript = '';
            let highestConfidence = 0;
            
            // Check all alternatives for the best confidence score
            for (let j = 0; j < event.results[i].length; j++) {
                const alternative = event.results[i][j];
                if (alternative.confidence > highestConfidence) {
                    highestConfidence = alternative.confidence;
                    bestTranscript = alternative.transcript;
                }
            }
            
            // If no good alternative was found, use the first one
            if (bestTranscript === '') {
                bestTranscript = event.results[i][0].transcript;
            }
            
            // Process the transcript
            if (event.results[i].isFinal) {
                // Add proper spacing and punctuation
                let processedTranscript = bestTranscript.trim();
                // Ensure there's a space between sentences if needed
                if (finalTranscript && !finalTranscript.endsWith(' ')) {
                    finalTranscript += ' ';
                }
                finalTranscript += processedTranscript + ' ';
            } else {
                interimTranscript += bestTranscript;
            }
        }

        // Update the text output with final transcript
        if (finalTranscript) {
            textOutput.value += finalTranscript;
        }
        
        // Show interim results with better visual indication
        if (interimTranscript) {
            const currentText = textOutput.value;
            // Show interim text in a way that makes it clear it's still processing
            textOutput.value = currentText + ' ' + interimTranscript;
            
            // Reset to just the final text after a short delay
            setTimeout(() => {
                textOutput.value = currentText;
            }, 1500); // Longer delay for better visibility
        }
    };

    recognition.onerror = (event) => {
        console.error('Speech recognition error', event.error);
        
        if (event.error === 'no-speech') {
            statusText.textContent = 'No speech detected. Please try again.';
        } else if (event.error === 'audio-capture') {
            statusText.textContent = 'No microphone detected. Please check your device.';
        } else if (event.error === 'not-allowed') {
            statusText.textContent = 'Microphone permission denied. Please allow access.';
        } else {
            statusText.textContent = `Error: ${event.error}`;
        }
        
        isRecording = false;
        updateUI();
    };

    recognition.onend = () => {
        console.log('Speech recognition ended');
        
        // If still in recording state but recognition ended, restart it with a small delay
        // This helps improve continuous recognition by giving the API a moment to reset
        if (isRecording) {
            setTimeout(() => {
                try {
                    recognition.start();
                    console.log('Recognition restarted');
                } catch (error) {
                    console.error('Error restarting recognition:', error);
                    isRecording = false;
                    updateUI();
                }
            }, 200); // Short delay to improve continuous recognition
        }
    };
    
    // S3 Integration Functions
    async function saveToS3() {
        if (!textOutput.value.trim()) {
            statusText.textContent = 'Nothing to save. Please record some speech first.';
            return;
        }
        
        try {
            statusText.textContent = 'Saving transcription to S3...';
            
            const response = await fetch('/api/save-transcription', {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                },
                body: JSON.stringify({
                    text: textOutput.value,
                    language: languageSelect.value
                }),
            });
            
            const result = await response.json();
            
            if (result.success) {
                statusText.textContent = 'Transcription saved to S3 successfully!';
                // Refresh the list of saved transcriptions
                loadSavedTranscriptions();
            } else {
                throw new Error(result.message || 'Failed to save transcription');
            }
        } catch (error) {
            console.error('Error saving to S3:', error);
            statusText.textContent = `Error saving to S3: ${error.message}`;
        }
    }
    
    async function loadSavedTranscriptions() {
        try {
            const response = await fetch('/api/transcriptions');
            const result = await response.json();
            
            if (result.success && savedList) {
                // Clear the current list
                savedList.innerHTML = '';
                
                if (result.transcriptions.length === 0) {
                    savedList.innerHTML = '<li class="no-items">No saved transcriptions found</li>';
                    return;
                }
                
                // Add each transcription to the list
                result.transcriptions.forEach(item => {
                    const li = document.createElement('li');
                    
                    const filename = item.key.split('/').pop();
                    const date = new Date(item.lastModified).toLocaleString();
                    
                    li.innerHTML = `
                        <div class="saved-item">
                            <span class="filename">${filename}</span>
                            <span class="date">${date}</span>
                            <a href="${item.url}" target="_blank" class="view-btn">View</a>
                        </div>
                    `;
                    
                    savedList.appendChild(li);
                });
            } else {
                console.error('Failed to load transcriptions:', result.message);
            }
        } catch (error) {
            console.error('Error loading transcriptions:', error);
            if (savedList) {
                savedList.innerHTML = '<li class="error">Error loading saved transcriptions</li>';
            }
        }
    }
});