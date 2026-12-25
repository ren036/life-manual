import { resumeStandalonePage } from './resumePage';
import { installVaultSession } from './storage/vault';
import { installScrollBoundary } from './scrollBoundary';
import { themeKey } from './preferences';
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { createTheme, localStorageColorSchemeManager, MantineProvider } from '@mantine/core';
import { ModalsProvider } from '@mantine/modals';
import { Notifications } from '@mantine/notifications';
import { HashRouter } from 'react-router';
import App from './App';
import { registerServiceWorker } from './serviceWorker';
import '@mantine/core/styles.css';
import '@mantine/notifications/styles.css';
import './styles.css';
import './theme.css';
import './redesign.css';
import './cookbook.css';
import './reading.css';
import './studio.css';
import './photography.css';
import './documents.css';
import './vault.css';
import './journal.css';

const theme = createTheme({
  primaryColor: 'pine',
  primaryShade: { light: 7, dark: 6 },
  defaultRadius: 'md',
  radius: { xs: '4px', sm: '6px', md: '12px', lg: '16px', xl: '20px' },
  fontFamily: '-apple-system, BlinkMacSystemFont, "PingFang SC", "Microsoft YaHei", sans-serif',
  fontSizes: { xs: '13px', sm: '15px', md: '16px', lg: '18px', xl: '21px' },
  headings: { fontFamily: 'var(--app-heading)', fontWeight: '700' },
  defaultGradient: { from: 'pine.8', to: 'pine.6', deg: 135 },
  components: {
    Button: { defaultProps: { radius: 'md', fw: 600 } },
    ActionIcon: { defaultProps: { radius: 'xl' } },
    TextInput: { defaultProps: { radius: 'md', size: 'md' } },
    Select: { defaultProps: { radius: 'lg', size: 'md' } },
    Textarea: { defaultProps: { radius: 'lg', size: 'md' } },
  },
  colors: {
    pine: [
      '#fff5f1',
      '#ffe6dd',
      '#ffcfc2',
      '#ffa68e',
      '#ff8063',
      '#fa6242',
      '#ef4d2d',
      '#e34223',
      '#cb351a',
      '#a52d18',
    ],
  },
});

const colorSchemeManager = localStorageColorSchemeManager({
  key: themeKey,
});

// 旧版本使用 #recipes/id 一类地址；HashRouter 使用 #/recipes/id。
installScrollBoundary();
installVaultSession();
resumeStandalonePage();
const legacyHash = window.location.hash.slice(1);
if (legacyHash && !legacyHash.startsWith('/')) {
  window.history.replaceState(
    null,
    '',
    `${window.location.pathname}${window.location.search}#/${legacyHash}`,
  );
}

// Reload clears in-memory dialogs but preserves the duplicate history entry.
if (window.history.state?.lifeManualOverlay && window.history.length > 1) window.history.back();

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <MantineProvider
      theme={theme}
      defaultColorScheme="light"
      colorSchemeManager={colorSchemeManager}
    >
      <ModalsProvider labels={{ confirm: '确认', cancel: '取消' }}>
        <Notifications position="bottom-center" zIndex={190} limit={3} />
        <HashRouter>
          <App />
        </HashRouter>
      </ModalsProvider>
    </MantineProvider>
  </StrictMode>,
);

registerServiceWorker();
