import path from 'node:path';
import { Document, Font, Link, Page, renderToBuffer, StyleSheet, Text, View } from '@react-pdf/renderer';
import type { JSONContent } from '@tiptap/core';
import type { ReactNode } from 'react';
import { isSafeLink } from '@/shared/editor-schema';
import { A4 } from '@/shared/page';
import { PRODUCT } from '@/shared/product';

const font = (name: string) => path.join(process.cwd(), 'assets', 'fonts', `Literata-${name}.ttf`);

Font.register({
  family: 'Literata',
  fonts: [
    { src: font('Regular') },
    { src: font('Italic'), fontStyle: 'italic' },
    { src: font('Bold'), fontWeight: 700 },
    { src: font('BoldItalic'), fontWeight: 700, fontStyle: 'italic' },
  ],
});
// Words stay whole at the end of a line, as they do in the editor.
Font.registerHyphenationCallback((word) => [word]);

/** The sizes are those of `.document` in globals.css, where 1px is 0.75pt. Here the margins of two blocks add up; there the larger one counts. */
const MARGIN = A4.margin * 0.75;

const styles = StyleSheet.create({
  page: { fontFamily: 'Literata', fontSize: 12, lineHeight: 1.6, color: '#1b2420', padding: MARGIN },
  block: { marginBottom: 9 },
  list: { marginBottom: 6 },
  h1: { fontSize: 21, fontWeight: 700, lineHeight: 1.25, marginTop: 12, marginBottom: 7.5 },
  h2: { fontSize: 16.5, fontWeight: 700, lineHeight: 1.3, marginTop: 9, marginBottom: 6 },
  h3: { fontSize: 13.5, fontWeight: 700, lineHeight: 1.35, marginTop: 6, marginBottom: 4.5 },
  item: { flexDirection: 'row' },
  marker: { width: 18 },
  itemText: { flex: 1 },
  quote: { paddingLeft: 12, borderLeftWidth: 2, borderLeftColor: '#c7cfca', color: '#55615b' },
  codeBlock: { marginBottom: 9, paddingVertical: 10.5, paddingHorizontal: 12, backgroundColor: '#f5f6f5', fontFamily: ['Courier', 'Literata'], fontSize: 9.75, lineHeight: 1.55 },
  rule: { marginTop: 9, marginBottom: 18, borderBottomWidth: 1, borderBottomColor: '#d5dad7' },
  footer: { position: 'absolute', bottom: MARGIN / 2 - 6, left: MARGIN, right: MARGIN, flexDirection: 'row', justifyContent: 'space-between', fontSize: 8.5, color: '#55615b' },
  footerTitle: { flex: 1, paddingRight: 24, maxLines: 1, textOverflow: 'ellipsis' },
});

const markStyles = StyleSheet.create({
  bold: { fontWeight: 700 },
  italic: { fontStyle: 'italic' },
  underline: { textDecoration: 'underline' },
  strike: { textDecoration: 'line-through' },
  code: { fontFamily: ['Courier', 'Literata'], fontSize: 10.5 },
  link: { color: '#1f5c4a', textDecoration: 'underline' },
});

function inline(nodes: JSONContent[] = []): ReactNode {
  if (nodes.length === 0) return ' ';
  return nodes.map((node, index) => {
    if (node.type === 'hardBreak') return '\n';
    const marks = node.marks ?? [];
    const style = marks.flatMap(({ type }) => (type in markStyles ? markStyles[type as keyof typeof markStyles] : []));
    const href: unknown = marks.find((mark) => mark.type === 'link')?.attrs?.href;
    if (isSafeLink(href)) return <Link key={index} src={href} style={style}>{node.text}</Link>;
    return <Text key={index} style={style}>{node.text}</Text>;
  });
}

type Alignment = 'left' | 'center' | 'right' | 'justify';
const alignment = (node: JSONContent) => ({ textAlign: (node.attrs?.textAlign as Alignment | null) ?? 'left' });

function List({ node }: { node: JSONContent }) {
  const first = Number(node.attrs?.start ?? 1);
  return (
    <View style={styles.list}>
      {node.content?.map((item, index) => (
        <View key={index} style={styles.item}>
          <Text style={styles.marker}>{node.type === 'orderedList' ? `${first + index}.` : '•'}</Text>
          <View style={styles.itemText}><Blocks nodes={item.content} tight /></View>
        </View>
      ))}
    </View>
  );
}

function Block({ node, tight }: { node: JSONContent; tight: boolean }) {
  switch (node.type) {
    case 'heading': {
      const style = [styles.h1, styles.h2, styles.h3][Number(node.attrs?.level ?? 1) - 1] ?? styles.h3;
      return <Text style={[style, alignment(node)]} minPresenceAhead={40}>{inline(node.content)}</Text>;
    }
    case 'bulletList': case 'orderedList': return <List node={node} />;
    case 'blockquote': return <View style={styles.quote}><Blocks nodes={node.content} /></View>;
    case 'codeBlock': return <Text style={styles.codeBlock}>{node.content?.map((child) => child.text).join('') || ' '}</Text>;
    case 'horizontalRule': return <View style={styles.rule} />;
    default: return <Text style={[tight ? { marginBottom: 3 } : styles.block, alignment(node)]}>{inline(node.content)}</Text>;
  }
}

const Blocks = ({ nodes = [], tight = false }: { nodes?: JSONContent[]; tight?: boolean }) =>
  nodes.map((node, index) => <Block key={index} node={node} tight={tight} />);

export async function renderPdf(title: string, content: JSONContent): Promise<Uint8Array> {
  return renderToBuffer(
    <Document title={title} creator={PRODUCT.name} producer={PRODUCT.name}>
      <Page size="A4" style={styles.page}>
        <Blocks nodes={content.content} />
        <View style={styles.footer} fixed>
          <Text style={styles.footerTitle}>{title}</Text>
          <Text render={({ pageNumber, totalPages }) => `Page ${pageNumber} of ${totalPages}`} />
        </View>
      </Page>
    </Document>,
  );
}
