// ============================================
// Conversation History State
// ============================================
let conversationHistory = [];

// ============================================
// Helper Functions (Defined at top level)
// ============================================

/**
 * Appends a message to the chat box and returns the message element
 * @param {string} sender - 'user' or 'bot'
 * @param {string} text - The message text
 * @param {HTMLElement} chatBox - The chat box element
 * @returns {HTMLElement} The created message element
 */
function appendMessage(sender, text, chatBox) {
  const msgWrapper = document.createElement('div');
  msgWrapper.classList.add('message', sender);
  
  const msgContent = document.createElement('div');
  msgContent.classList.add('message-content');
  msgContent.textContent = text;
  
  msgWrapper.appendChild(msgContent);
  chatBox.appendChild(msgWrapper);
  
  // Auto-scroll to latest message
  chatBox.scrollTop = chatBox.scrollHeight;

  return msgWrapper;
}

/**
 * Updates message content with parsed markdown-like formatting
 * @param {HTMLElement} messageElement - The message wrapper element
 * @param {string} text - The raw text with markdown-like formatting
 * @param {HTMLElement} chatBox - The chat box element
 */
function updateMessageContent(messageElement, text, chatBox) {
  const msgContent = messageElement.querySelector('.message-content') || document.createElement('div');
  msgContent.classList.add('message-content');
  
  // Parse and format the text
  const formattedHTML = parseMarkdownText(text);
  msgContent.innerHTML = formattedHTML;
  
  if (!messageElement.contains(msgContent)) {
    messageElement.innerHTML = '';
    messageElement.appendChild(msgContent);
  }
  
  // Auto-scroll to latest message
  chatBox.scrollTop = chatBox.scrollHeight;
}

/**
 * Parses markdown-like text and converts to HTML
 * @param {string} text - Raw text with markdown-like formatting
 * @returns {string} HTML formatted text
 */
function parseMarkdownText(text) {
  // Escape HTML special characters
  let html = text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');

  // Handle bold text: **text** → <strong>text</strong>
  html = html.replace(/\*\*(.*?)\*\*/g, '<strong>$1</strong>');

  // Split into lines for list processing
  const lines = html.split('\n');
  let result = [];
  let inOrderedList = false;
  let inUnorderedList = false;

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i].trim();
    
    if (!line) {
      // Empty line - close any open lists and add paragraph break
      if (inOrderedList) {
        result.push('</ol>');
        inOrderedList = false;
      }
      if (inUnorderedList) {
        result.push('</ul>');
        inUnorderedList = false;
      }
      if (result.length > 0 && !result[result.length - 1].includes('</')) {
        result.push('<br>');
      }
      continue;
    }

    // Check for ordered list items (1. , 2. , etc.)
    const orderedMatch = line.match(/^\d+\.\s+(.*)$/);
    if (orderedMatch) {
      if (!inOrderedList) {
        result.push('<ol>');
        inOrderedList = true;
      }
      result.push(`<li>${orderedMatch[1]}</li>`);
      continue;
    }

    // Check for unordered list items (-, *, •)
    const unorderedMatch = line.match(/^[-*•]\s+(.*)$/);
    if (unorderedMatch) {
      if (!inUnorderedList) {
        result.push('<ul>');
        inUnorderedList = true;
      }
      result.push(`<li>${unorderedMatch[1]}</li>`);
      continue;
    }

    // Regular text
    if (inOrderedList) {
      result.push('</ol>');
      inOrderedList = false;
    }
    if (inUnorderedList) {
      result.push('</ul>');
      inUnorderedList = false;
    }
    result.push(`<p>${line}</p>`);
  }

  // Close any remaining open lists
  if (inOrderedList) {
    result.push('</ol>');
  }
  if (inUnorderedList) {
    result.push('</ul>');
  }

  // Join and clean up
  let finalHTML = result.join('');
  
  // Clean up extra <p> tags and <br> tags
  finalHTML = finalHTML.replace(/<p><\/p>/g, '');
  finalHTML = finalHTML.replace(/<p>(<(ol|ul)>)/g, '$1');
  finalHTML = finalHTML.replace(/(<\/(ol|ul)>)<\/p>/g, '$1');

  return finalHTML;
}

// ============================================
// Initialize when DOM is ready
// ============================================
document.addEventListener('DOMContentLoaded', function () {
  // Get DOM elements
  const form = document.getElementById('chat-form');
  const input = document.getElementById('user-input');
  const chatBox = document.getElementById('chat-box');
  const themeToggle = document.getElementById('theme-toggle');
  const htmlElement = document.documentElement;

  // Initialize Dark Mode
  const savedTheme = localStorage.getItem('chatbot-theme') || 'light';
  htmlElement.setAttribute('data-theme', savedTheme);
  themeToggle.textContent = savedTheme === 'light' ? '🌙' : '☀️';

  // Dark Mode Toggle Event
  themeToggle.addEventListener('click', function () {
    const currentTheme = htmlElement.getAttribute('data-theme');
    const newTheme = currentTheme === 'light' ? 'dark' : 'light';
    
    htmlElement.setAttribute('data-theme', newTheme);
    localStorage.setItem('chatbot-theme', newTheme);
    themeToggle.textContent = newTheme === 'light' ? '🌙' : '☀️';
  });

  // Form Submission Handler
  form.addEventListener('submit', async function (e) {
    e.preventDefault();

    const userMessage = input.value.trim();
    if (!userMessage) {
      return;
    }

    // Clear input field
    input.value = '';
    input.disabled = true;
    form.querySelector('button').disabled = true;

    // Add user message to chat
    appendMessage('user', userMessage, chatBox);

    // Add user message to conversation history
    conversationHistory.push({
      role: 'user',
      text: userMessage
    });

    // Show "Thinking..." message and get its element reference
    const thinkingMessageElement = appendMessage('bot', 'Thinking..., please wait...', chatBox);

    try {
      // Send message to backend API
      const response = await fetch('/api/chat', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({
          conversation: conversationHistory
        })
      });

      // Check if response is OK
      if (!response.ok) {
        throw new Error(`API error: ${response.status} ${response.statusText}`);
      }

      const data = await response.json();

      // Validate response contains result property
      if (!data.result) {
        throw new Error('No result received from server');
      }

      const botMessage = data.result;

      // Add bot message to conversation history
      conversationHistory.push({
        role: 'model',
        text: botMessage
      });

      // Replace "Thinking..." message with actual response (parsed)
      updateMessageContent(thinkingMessageElement, botMessage, chatBox);

    } catch (error) {
      console.error('Error communicating with chatbot:', error);

      // Replace "Thinking..." message with error message
      const errorMessage = error.message.includes('API error')
        ? 'Failed to get response from server.'
        : 'Sorry, no response received.';
      
      thinkingMessageElement.textContent = errorMessage;
      thinkingMessageElement.classList.remove('bot');
      thinkingMessageElement.classList.add('error');

      // Remove the last user message from history since we failed to get a response
      conversationHistory.pop();

    } finally {
      // Re-enable form inputs
      input.disabled = false;
      form.querySelector('button').disabled = false;
      input.focus();
    }
  });

});
