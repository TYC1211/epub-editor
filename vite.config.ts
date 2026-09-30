import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig({
  plugins: [react()],
  build: { rolldownOptions: { output: { codeSplitting: { groups: [
    { name: 'editor', test: /node_modules[\\/](?:@codemirror|codemirror|@lezer)[\\/]/ },
    { name: 'react', test: /node_modules[\\/](?:react|react-dom|scheduler)[\\/]/ },
    { name: 'epub', test: /node_modules[\\/](?:jszip|pako|css-tree|mdn-data)[\\/]/ },
  ] } } } },
});
