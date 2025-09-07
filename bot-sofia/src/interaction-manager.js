const fs = require('fs').promises;
const path = require('path');

class InteractionManager {
    constructor() {
        this.interactionsFile = path.join(__dirname, 'user-interactions.json');
        this.interactions = { interactions: [] };
        this.loadInteractions();
    }

    async loadInteractions() {
        try {
            const data = await fs.readFile(this.interactionsFile, 'utf8');
            this.interactions = JSON.parse(data);
        } catch (error) {
            if (error.code === 'ENOENT') {
                // File doesn't exist, create it with empty structure
                await this.saveInteractions();
            } else {
                console.error('❌ Error loading interactions:', error);
            }
        }
    }

    async saveInteractions() {
        try {
            await fs.writeFile(
                this.interactionsFile,
                JSON.stringify(this.interactions, null, 2),
                'utf8'
            );
        } catch (error) {
            console.error('❌ Error saving interactions:', error);
        }
    }

    async addInteraction(phoneNumber, userMessage, botResponse, language = 'es') {
        // Ignorar mensajes de status@broadcast
        if (phoneNumber === 'status@broadcast') {
            console.log('🚫 Ignorando interacción de status@broadcast');
            return;
        }
        
        // Find or create user entry
        let userEntry = this.interactions.interactions.find(
            entry => entry.phoneNumber === phoneNumber
        );

        if (!userEntry) {
            userEntry = {
                phoneNumber,
                messages: []
            };
            this.interactions.interactions.push(userEntry);
        }

        // Add new message
        userEntry.messages.push({
            timestamp: new Date().toISOString(),
            userMessage,
            botResponse,
            language
        });

        // Save to file
        await this.saveInteractions();
    }

    async getUserInteractions(phoneNumber) {
        const userEntry = this.interactions.interactions.find(
            entry => entry.phoneNumber === phoneNumber
        );
        return userEntry ? userEntry.messages : [];
    }

    async getLastInteraction(phoneNumber) {
        const userEntry = this.interactions.interactions.find(
            entry => entry.phoneNumber === phoneNumber
        );
        return userEntry && userEntry.messages.length > 0
            ? userEntry.messages[userEntry.messages.length - 1]
            : null;
    }
}

// Create and export a singleton instance
const interactionManager = new InteractionManager();
module.exports = interactionManager; 