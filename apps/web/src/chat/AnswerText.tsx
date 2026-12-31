import { getLanguage, type Reference } from '@ananas/core';
import { Fragment, type ReactNode } from 'react';
import { readBlocks } from './markdown.ts';

interface Props {
  text: string;
  references: Reference[];
}

/** Models write a little Markdown. This shows the parts they use. Nothing is ever put into the page as HTML. */
export function AnswerText({ text, references }: Props) {
  const inline = (line: string) => renderInline(line, references);
  return (
    <div className="answer-text" dir="auto">
      {readBlocks(text).map((block, i) => {
        const key = `${i}-${block.type}`;
        if (block.type === 'code')
          return (
            <pre key={key} dir="ltr">
              <code>{block.lines.join('\n')}</code>
            </pre>
          );
        if (block.type === 'heading') return <h3 key={key}>{inline(block.lines.join(' '))}</h3>;
        if (block.type === 'list') {
          const List = block.ordered ? 'ol' : 'ul';
          return (
            <List key={key}>
              {block.lines.map((line, at) => (
                // biome-ignore lint/suspicious/noArrayIndexKey: lines are only ever added at the end
                <li key={at}>{inline(line)}</li>
              ))}
            </List>
          );
        }
        return <p key={key}>{inline(block.lines.join(' '))}</p>;
      })}
    </div>
  );
}

const INLINE = /(\*\*.+?\*\*|`[^`]+`|\*[^*\s][^*]*\*|\[\d+\]|\[[^\]]+\]\([^)\s]+\))/g;

function renderInline(line: string, references: Reference[]): ReactNode {
  return line.split(INLINE).map((part, i) => {
    const key = `${i}-${part.slice(0, 8)}`;
    const number = /^\[(\d+)\]$/.exec(part)?.[1];
    if (number) return <Cite key={key} number={Number(number)} reference={references[Number(number) - 1]} />;
    if (part.startsWith('**') && part.endsWith('**') && part.length > 4)
      return <strong key={key}>{renderInline(part.slice(2, -2), references)}</strong>;
    if (part.startsWith('`') && part.endsWith('`') && part.length > 2) return <code key={key}>{part.slice(1, -1)}</code>;
    if (part.startsWith('*') && part.endsWith('*') && part.length > 2) return <em key={key}>{part.slice(1, -1)}</em>;
    // A model can make up addresses, so only its words are shown. The real links are in the list of sources.
    const link = /^\[([^\]]+)\]\([^)]+\)$/.exec(part);
    return <Fragment key={key}>{link ? link[1] : part}</Fragment>;
  });
}

function Cite({ number, reference }: { number: number; reference: Reference | undefined }) {
  if (!reference) return null;
  const { lang, title, url } = reference.result;
  return (
    <a className="cite" href={url} target="_blank" rel="noreferrer" title={`${title} (${getLanguage(lang).name})`} dir="ltr">
      {number}
      <span>{lang}</span>
    </a>
  );
}
