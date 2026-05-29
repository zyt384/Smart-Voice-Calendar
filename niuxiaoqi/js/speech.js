/**
 * 语音识别与语音合成封装
 */

export class SpeechManager {
  constructor() {
    this.recognition = null;
    this.isListening = false;
    this.isSupported = false;
    this.onResult = null;
    this.onStatusChange = null;
    this.onError = null;

    this._initRecognition();
  }

  _initRecognition() {
    const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!SpeechRecognition) return;

    this.recognition = new SpeechRecognition();
    this.recognition.lang = 'zh-CN';
    this.recognition.continuous = false;
    this.recognition.interimResults = true;
    this.recognition.maxAlternatives = 1;
    this.isSupported = true;

    this.recognition.onstart = () => {
      this.isListening = true;
      this._emitStatus('正在聆听...');
    };

    this.recognition.onresult = (event) => {
      let transcript = '';
      let isFinal = false;

      for (let i = event.resultIndex; i < event.results.length; i++) {
        transcript += event.results[i][0].transcript;
        if (event.results[i].isFinal) isFinal = true;
      }

      if (this.onResult) {
        this.onResult(transcript, isFinal);
      }
    };

    this.recognition.onend = () => {
      this.isListening = false;
      this._emitStatus('点击麦克风开始说话');
    };

    this.recognition.onerror = (event) => {
      this.isListening = false;
      const messages = {
        'not-allowed': '请允许麦克风权限后重试',
        'no-speech': '没有检测到语音，请再试一次',
        'network': '网络错误，请检查网络连接',
        'aborted': '语音识别已取消',
      };
      const msg = messages[event.error] || `语音识别错误: ${event.error}`;
      this._emitStatus(msg);
      if (this.onError) this.onError(msg);
    };
  }

  _emitStatus(status) {
    if (this.onStatusChange) this.onStatusChange(status);
  }

  start() {
    if (!this.isSupported) {
      const msg = '当前浏览器不支持语音识别，请使用 Chrome 或 Edge';
      this._emitStatus(msg);
      if (this.onError) this.onError(msg);
      return false;
    }

    if (this.isListening) {
      this.stop();
      return false;
    }

    try {
      this.recognition.start();
      return true;
    } catch {
      return false;
    }
  }

  stop() {
    if (this.recognition && this.isListening) {
      this.recognition.stop();
    }
  }

  /**
   * 语音播报
   * @param {string} text
   * @param {object} [options]
   */
  speak(text, options = {}) {
    if (!window.speechSynthesis) return;

    window.speechSynthesis.cancel();

    const utterance = new SpeechSynthesisUtterance(text);
    utterance.lang = 'zh-CN';
    utterance.rate = options.rate || 1.0;
    utterance.pitch = options.pitch || 1.0;

    const voices = window.speechSynthesis.getVoices();
    const zhVoice = voices.find(v => v.lang.startsWith('zh'));
    if (zhVoice) utterance.voice = zhVoice;

    if (options.onEnd) utterance.onend = options.onEnd;

    window.speechSynthesis.speak(utterance);
  }

  stopSpeaking() {
    if (window.speechSynthesis) {
      window.speechSynthesis.cancel();
    }
  }
}
