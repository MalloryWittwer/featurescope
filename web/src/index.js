import React from 'react';
import ReactDOM from 'react-dom';
import './index.css';
import App from './App';
import { readEmbeddedData } from './dataset';

ReactDOM.render(
  <React.StrictMode>
    <App embeddedData={readEmbeddedData()} />
  </React.StrictMode>,
  document.getElementById('root')
);