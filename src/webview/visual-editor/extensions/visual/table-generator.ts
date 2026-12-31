import { EditorView } from '@codemirror/view'

export const tableGeneratorTheme = EditorView.baseTheme({
  '.table-generator': {
    position: 'relative',
    '--table-generator-inactive-border-width': '1px',
    '--table-generator-active-border-width': '1px',
    '--table-generator-focus-border-width': '2px',
    '--table-generator-focus-negative-border-width': '-2px',
  },

  // Focused for keyboard shortcuts, which needs no ring around the table.
  '.table-generator.ol-cm-tabular:focus': {
    outline: 'none',
  },

  '.table-generator-cell.selected': {
    'background-color': 'var(--vscode-editor-selectionBackground)',
  },

  '.table-generator-cell:focus-visible': {
    outline: 'none',
  },

  '.table-generator-cell': {
    border:
      'var(--table-generator-inactive-border-width) solid var(--vscode-editorWidget-border, var(--vscode-panel-border))',
    'min-width': '40px',
    height: '30px',
    '&.selection-edge-top': {
      '--shadow-top':
        '0 var(--table-generator-focus-negative-border-width) 0 var(--vscode-focusBorder)',
    },
    '&.selection-edge-bottom': {
      '--shadow-bottom':
        '0 var(--table-generator-focus-border-width) 0 var(--vscode-focusBorder)',
    },
    '&.selection-edge-left': {
      '--shadow-left':
        'var(--table-generator-focus-negative-border-width) 0 0 var(--vscode-focusBorder)',
    },
    '&.selection-edge-right': {
      '--shadow-right':
        'var(--table-generator-focus-border-width) 0 0 var(--vscode-focusBorder)',
    },
    'box-shadow':
      'var(--shadow-top, 0 0 0 transparent), var(--shadow-bottom, 0 0 0 transparent), var(--shadow-left, 0 0 0 transparent), var(--shadow-right, 0 0 0 transparent)',
    '&.table-generator-cell-border-left': {
      'border-left-style': 'solid',
      'border-left-color': 'var(--vscode-descriptionForeground)',
      'border-left-width': 'var(--table-generator-active-border-width)',
    },

    '&.table-generator-cell-border-right': {
      'border-right-style': 'solid',
      'border-right-color': 'var(--vscode-descriptionForeground)',
      'border-right-width': 'var(--table-generator-active-border-width)',
    },

    '&.table-generator-row-border-top': {
      'border-top-style': 'solid',
      'border-top-color': 'var(--vscode-descriptionForeground)',
      'border-top-width': 'var(--table-generator-active-border-width)',
    },

    '&.table-generator-row-border-bottom': {
      'border-bottom-style': 'solid',
      'border-bottom-color': 'var(--vscode-descriptionForeground)',
      'border-bottom-width': 'var(--table-generator-active-border-width)',
    },
    '& .table-generator-cell-render': {
      'overflow-x': 'auto',
      'overflow-y': 'hidden',
      width: '100%',
    },
  },

  '.table-generator-table': {
    'table-layout': 'fixed',
    width: '95%',
    'max-width': '95%',
    margin: '0 auto',
    cursor: 'text',

    '& td': {
      padding: '0 0.25em',
      'vertical-align': 'top',

      '&.alignment-left': {
        'text-align': 'left',
      },
      '&.alignment-right': {
        'text-align': 'right',
      },
      '&.alignment-center': {
        'text-align': 'center',
      },
      '&.alignment-paragraph': {
        'text-align': 'justify',
      },
    },
  },

  // Leaves room for the button that adds a row.
  '.ol-cm-tabular': {
    'padding-bottom': '16px',
  },

  '.table-generator-add-button': {
    position: 'absolute',
    display: 'flex',
    'align-items': 'center',
    'justify-content': 'center',
    padding: '0',
    border: 'none',
    'border-radius': '4px',
    background: 'var(--vscode-button-secondaryBackground)',
    color: 'var(--vscode-descriptionForeground)',
    font: '14px/1 var(--vscode-font-family, sans-serif)',
    cursor: 'pointer',
    opacity: '0',
    transition: 'opacity 0.1s',

    '.table-generator:hover > &, &:focus-visible': {
      opacity: '1',
    },
    '&:hover': {
      background:
        'var(--vscode-button-secondaryHoverBackground)',
      color: 'var(--vscode-button-secondaryForeground)',
    },
    '&.add-row': {
      left: '0',
      right: '0',
      bottom: '0',
      height: '13px',
    },
    '&.add-column': {
      top: '0',
      right: '-16px',
      bottom: '16px',
      width: '13px',
    },
  },

  '.table-generator-cell-input': {
    display: 'block',
    color: 'inherit',
    'background-color': 'transparent',
    width: '100%',
    'text-align': 'inherit',
    'min-height': '1.5em',
    margin: '0',
    border: '0',
    padding: '0',
    resize: 'none',
    'box-sizing': 'border-box',
    overflow: 'hidden',
    font: 'inherit',
    'line-height': 'inherit',
    '&:focus, &:focus-visible': {
      outline: 'none',
    },
  },

  '.ol-cm-environment-table.table-generator-error-container, .ol-cm-environment-table.ol-cm-tabular':
    {
      background: 'var(--vscode-textBlockQuote-background)',
    },

  '.table-generator-column-indicator-button': {
    verticalAlign: 'middle',
    borderRadius: '4px',
    padding: '2px 4px 2px 4px',
    background: 'var(--vscode-button-secondaryBackground)',
    margin: 0,
    border: 'none',
    fontFamily: 'var(--vscode-font-family)',
    fontSize: '12px',
    lineHeight: '16px',
    fontWeight: 400,
    display: 'flex',
    maxWidth: '100%',
    color: 'var(--vscode-button-secondaryForeground)',

    '&:hover': {
      background:
        'var(--vscode-button-secondaryHoverBackground)',
      color: 'var(--vscode-button-secondaryForeground)',
    },
  },
  '.table-generator-column-widths-row': {
    height: '20px',
    '& td': {
      lineHeight: '1',
    },
  },
})
