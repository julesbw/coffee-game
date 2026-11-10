const isLabRoute = window.location.pathname === '/lab/barista' || window.location.pathname === '/lab/barista/';

if (import.meta.env.DEV && isLabRoute) {
  await import('./lab/main');
} else {
  await import('./main');
}
