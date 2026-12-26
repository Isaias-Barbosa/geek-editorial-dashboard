import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import App from './App';
import { EditorialProvider } from './editorial';
import './styles.css';

createRoot(document.getElementById('root')!).render(
  <StrictMode><EditorialProvider><App /></EditorialProvider></StrictMode>,
);
