import React from 'react';
import { createRoot } from 'react-dom/client';
import '@fontsource/press-start-2p/latin-400.css';
import '@fontsource/pixelify-sans/latin-400.css';
import App from './App.jsx';
import './styles/style.css';

createRoot(document.getElementById('root')).render(<App />);
