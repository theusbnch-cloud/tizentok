(function () {
  var re = /(^|[{;\s])(inset(-inline|-block)?(-start|-end)?|margin-inline|margin-block|padding-inline|padding-block|aspect-ratio)\s*:/g;
  var out = { sheets: document.styleSheets.length, rulesWith: {}, styleTags: 0, styleTextWith: 0, styleTextEmpty: 0, samples: [], links: 0, linkReadable: 0 };
  [].forEach.call(document.querySelectorAll('style'), function (s) { out.styleTags++; var t = s.textContent || ''; if (!t.trim()) out.styleTextEmpty++; if (re.test(t)) out.styleTextWith++; re.lastIndex = 0; });
  [].forEach.call(document.styleSheets, function (sh) {
    var rules; try { rules = sh.cssRules; } catch (e) { out.links++; return; }
    if (sh.href) out.linkReadable++;
    (function walk(rs) { [].forEach.call(rs || [], function (r) { if (r.cssRules) walk(r.cssRules); var t = r.cssText || ''; var m; re.lastIndex = 0; while ((m = re.exec(t))) { out.rulesWith[m[2]] = (out.rulesWith[m[2]] || 0) + 1; if (out.samples.length < 6 && m[2] !== 'aspect-ratio') out.samples.push(t.slice(0, 140)); } }); })(rules);
  });
  return out;
})()
