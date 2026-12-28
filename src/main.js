import { h, render } from 'preact';
import App from './app.js';
import './styles.css';

render(h(App), document.getElementById('app'));

if (import.meta.env.PROD && 'serviceWorker' in navigator) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register(new URL('./sw.js', document.baseURI)).catch(error => {
      console.warn('Mode offline belum tersedia', error);
    });
  });
}
