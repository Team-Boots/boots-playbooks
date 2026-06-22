const MAX_MERMAID_DIAGRAMS = 12;
const MAX_MERMAID_SOURCE_LENGTH = 16_000;

export function renderMarkdown(source) {
  const lines = String(source ?? '').replace(/\r\n/g, '\n').split('\n');
  const html = [];
  let inList = false;
  let codeFence = null;
  let mermaidDiagrams = 0;

  for (const line of lines) {
    if (codeFence) {
      const closingFence = line.match(/^\s*(`{3,})\s*$/);
      if (closingFence && closingFence[1].length >= codeFence.length) {
        const code = codeFence.lines.join('\n');
        const allowMermaid =
          codeFence.language === 'mermaid' &&
          mermaidDiagrams < MAX_MERMAID_DIAGRAMS &&
          code.length <= MAX_MERMAID_SOURCE_LENGTH;
        html.push(renderCodeFence(codeFence.language, code, { allowMermaid }));
        if (codeFence.language === 'mermaid') mermaidDiagrams += 1;
        codeFence = null;
        continue;
      }
      codeFence.lines.push(line);
      continue;
    }

    const openingFence = line.match(/^\s*(`{3,})([^`]*)$/);
    if (openingFence) {
      if (inList) {
        html.push('</ul>');
        inList = false;
      }
      codeFence = {
        length: openingFence[1].length,
        language: (openingFence[2] ?? '').trim().split(/\s+/)[0].toLowerCase(),
        lines: [],
      };
      continue;
    }

    if (!line.trim()) {
      if (inList) {
        html.push('</ul>');
        inList = false;
      }
      continue;
    }

    const heading = line.match(/^(#{1,4})\s+(.+)$/);
    if (heading) {
      if (inList) {
        html.push('</ul>');
        inList = false;
      }
      const level = Math.min(heading[1].length + 1, 4);
      html.push(`<h${level}>${inlineMarkdown(heading[2])}</h${level}>`);
      continue;
    }

    const listItem = line.match(/^\s*[-*]\s+(.+)$/);
    if (listItem) {
      if (!inList) {
        html.push('<ul>');
        inList = true;
      }
      html.push(`<li>${inlineMarkdown(listItem[1])}</li>`);
      continue;
    }

    if (inList) {
      html.push('</ul>');
      inList = false;
    }

    html.push(`<p>${inlineMarkdown(line)}</p>`);
  }

  if (codeFence) {
    const code = codeFence.lines.join('\n');
    const allowMermaid =
      codeFence.language === 'mermaid' &&
      mermaidDiagrams < MAX_MERMAID_DIAGRAMS &&
      code.length <= MAX_MERMAID_SOURCE_LENGTH;
    html.push(renderCodeFence(codeFence.language, code, { allowMermaid }));
  }
  if (inList) html.push('</ul>');
  return `<article class="prose">${html.join('')}</article>`;
}

function renderCodeFence(language, source, options = {}) {
  if (language === 'mermaid' && options.allowMermaid) {
    const sanitizedSource = sanitizeMermaidSource(source);
    return `<figure class="diagram-block"><pre class="mermaid" data-diagram="mermaid">${escapeHtml(sanitizedSource)}</pre></figure>`;
  }

  return `<pre><code>${escapeHtml(source)}</code></pre>`;
}

function sanitizeMermaidSource(source) {
  return stripMermaidFrontmatter(source)
    .replace(/^\s*%%\{.*\}%%\s*$/gm, '')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

function stripMermaidFrontmatter(source) {
  const lines = source.replace(/\r\n/g, '\n').split('\n');
  const firstContentIndex = lines.findIndex((line) => line.trim());
  if (firstContentIndex === -1 || lines[firstContentIndex].trim() !== '---') return source;

  const closingIndex = lines.findIndex((line, index) => index > firstContentIndex && line.trim() === '---');
  if (closingIndex === -1) return source;

  return [...lines.slice(0, firstContentIndex), ...lines.slice(closingIndex + 1)].join('\n');
}

function inlineMarkdown(value) {
  const codeSpans = [];
  const protectedText = escapeHtml(value).replace(/`([^`]+)`/g, (_, code) => {
    const index = codeSpans.push(`<code>${code}</code>`) - 1;
    return `\u0000CODE${index}\u0000`;
  });

  return protectedText
    .replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>')
    .replace(/\*([^*]+)\*/g, '<em>$1</em>')
    .replace(/\u0000CODE(\d+)\u0000/g, (_, index) => codeSpans[Number(index)] ?? '');
}

function escapeHtml(value) {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}
