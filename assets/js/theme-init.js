(function () {
  try {
    var root = document.documentElement;
    var currentVer = root.dataset.themeVersion || '1';
    var storedVer = localStorage.getItem('portfolio-theme-version');
    if (storedVer === currentVer) {
      var t = localStorage.getItem('portfolio-theme');
      if (t === 'light' || t === 'dark') root.dataset.theme = t;
    } else {
      localStorage.removeItem('portfolio-theme');
      localStorage.setItem('portfolio-theme-version', currentVer);
    }
  } catch (e) {}
})();
