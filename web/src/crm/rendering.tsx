import React from 'react'

export const parseInlineMarkdown = (text: string): React.ReactNode => {
  if (!text) return '';
  const parts: React.ReactNode[] = [];
  let remaining = text;
  let keyIdx = 0;
  
  while (remaining.length > 0) {
    const boldIdx = remaining.indexOf('**');
    const codeIdx = remaining.indexOf('`');
    const italicIdx = remaining.indexOf('*');
    
    const indices = [
      { type: 'bold', index: boldIdx, len: 2 },
      { type: 'code', index: codeIdx, len: 1 },
      { type: 'italic', index: italicIdx, len: 1 }
    ].filter(x => x.index !== -1).sort((a, b) => a.index - b.index);
    
    if (indices.length === 0) {
      parts.push(remaining);
      break;
    }
    
    const first = indices[0];
    if (first.index > 0) {
      parts.push(remaining.substring(0, first.index));
    }
    
    const rest = remaining.substring(first.index + first.len);
    const closeIdx = rest.indexOf(first.type === 'bold' ? '**' : first.type === 'code' ? '`' : '*');
    
    if (closeIdx === -1) {
      parts.push(remaining.substring(first.index, first.index + first.len));
      remaining = rest;
    } else {
      const innerText = rest.substring(0, closeIdx);
      if (first.type === 'bold') {
        parts.push(<strong key={keyIdx++}>{innerText}</strong>);
      } else if (first.type === 'code') {
        parts.push(
          <code key={keyIdx++} style={{ background: 'rgba(0,0,0,0.06)', padding: '2px 4px', borderRadius: '4px', fontFamily: 'monospace' }}>
            {innerText}
          </code>
        );
      } else if (first.type === 'italic') {
        parts.push(<em key={keyIdx++}>{innerText}</em>);
      }
      remaining = rest.substring(closeIdx + (first.type === 'bold' ? 2 : 1));
    }
  }
  return parts;
};

export const renderMarkdown = (text: string): React.ReactNode => {
  if (!text) return null;
  const lines = text.split('\n');
  return lines.map((line, idx) => {
    // 1. Headers: ### Title
    if (line.trim().startsWith('### ')) {
      return (
        <h3 key={idx} style={{ margin: '12px 0 6px', fontSize: '15px', fontWeight: '900', color: 'var(--charcoal)' }}>
          {line.trim().replace('### ', '')}
        </h3>
      );
    }
    // 2. Bullet list: - item or * item
    if (line.trim().startsWith('- ') || line.trim().startsWith('* ')) {
      const cleanLine = line.trim().substring(2);
      return (
        <ul key={idx} style={{ margin: '2px 0', paddingLeft: '20px', listStyleType: 'disc' }}>
          <li style={{ margin: 0 }}>{parseInlineMarkdown(cleanLine)}</li>
        </ul>
      );
    }
    // 3. Numbered list: 1. item
    const numMatch = line.trim().match(/^(\d+)\.\s(.*)/);
    if (numMatch) {
      return (
        <ol key={idx} style={{ margin: '2px 0', paddingLeft: '20px', listStyleType: 'decimal' }}>
          <li style={{ margin: 0 }}>{parseInlineMarkdown(numMatch[2])}</li>
        </ol>
      );
    }
    // 4. Regular paragraph
    if (line.trim() === '') {
      return <div key={idx} style={{ height: '8px' }} />;
    }
    return (
      <p key={idx} style={{ margin: '4px 0', minHeight: '1.2em' }}>
        {parseInlineMarkdown(line)}
      </p>
    );
  });
};
