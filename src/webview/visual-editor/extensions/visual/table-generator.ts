import { EditorView } from '@codemirror/view'

export const tableGeneratorTheme = EditorView.baseTheme({
  '&dark .table-generator': {
    '--table-generator-active-border-color': '#fff',
    '--table-generator-divider-color': 'rgba(125,125,125,0.3)',
    '--table-generator-focus-border-color': '#5d7498',
    '--table-generator-inactive-border-color': 'rgba(255, 255, 255, 0.14)',
    '--table-generator-selected-background-color': '#ffffff2a',
    '--table-generator-add-button-color': '#777',
    '--table-generator-toolbar-button-active-background':
      'rgba(125, 125, 125, 0.4)',
    '--table-generator-toolbar-button-color': '#fff',
    '--table-generator-toolbar-button-hover-background':
      'rgba(125, 125, 125, 0.2)',
    '--table-generator-column-size-indicator-background': 'var(--neutral-80)',
    '--table-generator-column-size-indicator-hover-background':
      'var(--neutral-70)',
    '--table-generator-column-size-indicator-color': 'white',
    '--table-generator-column-size-indicator-hover-color': 'white',
  },

  '&light .table-generator': {
    '--table-generator-active-border-color': '#666',
    '--table-generator-divider-color':
      'var(--vscode-panel-border, #e5e5e5)',
    '--table-generator-focus-border-color':
      'var(--vscode-focusBorder, #007fd4)',
    '--table-generator-inactive-border-color': '#e4e4e4',
    '--table-generator-selected-background-color':
      'var(--vscode-editor-selectionBackground, rgba(0, 122, 204, 0.2))',
    '--table-generator-add-button-color':
      'var(--vscode-disabledForeground, #999)',
    '--table-generator-toolbar-button-active-background':
      'rgba(47, 58, 76, 0.16)',
    '--table-generator-toolbar-button-color':
      'var(--vscode-editorWidget-foreground, #333)',
    '--table-generator-toolbar-button-hover-background':
      'rgba(47, 58, 76, 0.08)',
    '--table-generator-column-size-indicator-background': '#E7E9EE',
    '--table-generator-column-size-indicator-hover-background': '#D7DADF',
    '--table-generator-column-size-indicator-color': 'black',
    '--table-generator-column-size-indicator-hover-color': 'black',
  },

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
    'background-color': 'var(--table-generator-selected-background-color)',
  },

  '.table-generator-cell:focus-visible': {
    outline: 'none',
  },

  '.table-generator-cell': {
    border:
      'var(--table-generator-inactive-border-width) solid var(--table-generator-inactive-border-color)',
    'min-width': '40px',
    height: '30px',
    '&.selection-edge-top': {
      '--shadow-top':
        '0 var(--table-generator-focus-negative-border-width) 0 var(--table-generator-focus-border-color)',
    },
    '&.selection-edge-bottom': {
      '--shadow-bottom':
        '0 var(--table-generator-focus-border-width) 0 var(--table-generator-focus-border-color)',
    },
    '&.selection-edge-left': {
      '--shadow-left':
        'var(--table-generator-focus-negative-border-width) 0 0 var(--table-generator-focus-border-color)',
    },
    '&.selection-edge-right': {
      '--shadow-right':
        'var(--table-generator-focus-border-width) 0 0 var(--table-generator-focus-border-color)',
    },
    'box-shadow':
      'var(--shadow-top, 0 0 0 transparent), var(--shadow-bottom, 0 0 0 transparent), var(--shadow-left, 0 0 0 transparent), var(--shadow-right, 0 0 0 transparent)',
    '&.table-generator-cell-border-left': {
      'border-left-style': 'solid',
      'border-left-color': 'var(--table-generator-active-border-color)',
      'border-left-width': 'var(--table-generator-active-border-width)',
    },

    '&.table-generator-cell-border-right': {
      'border-right-style': 'solid',
      'border-right-color': 'var(--table-generator-active-border-color)',
      'border-right-width': 'var(--table-generator-active-border-width)',
    },

    '&.table-generator-row-border-top': {
      'border-top-style': 'solid',
      'border-top-color': 'var(--table-generator-active-border-color)',
      'border-top-width': 'var(--table-generator-active-border-width)',
    },

    '&.table-generator-row-border-bottom': {
      'border-bottom-style': 'solid',
      'border-bottom-color': 'var(--table-generator-active-border-color)',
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
    background: 'var(--table-generator-toolbar-button-hover-background)',
    color: 'var(--table-generator-add-button-color)',
    font: '14px/1 var(--vscode-font-family, sans-serif)',
    cursor: 'pointer',
    opacity: '0',
    transition: 'opacity 0.1s',

    '.table-generator:hover > &, &:focus-visible': {
      opacity: '1',
    },
    '&:hover': {
      background:
        'var(--table-generator-toolbar-button-active-background)',
      color: 'var(--table-generator-toolbar-button-color)',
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
      background: 'rgba(125, 125, 125, 0.05)',
      'font-family': 'var(--bs-body-font-family)',
    },

  '.table-generator-column-indicator-button': {
    verticalAlign: 'middle',
    borderRadius: '4px',
    padding: '2px 4px 2px 4px',
    background: 'var(--table-generator-column-size-indicator-background)',
    margin: 0,
    border: 'none',
    fontFamily: 'Lato, sans-serif',
    fontSize: '12px',
    lineHeight: '16px',
    fontWeight: 400,
    display: 'flex',
    maxWidth: '100%',
    color: 'var(--table-generator-column-size-indicator-color)',

    '&:hover': {
      background:
        'var(--table-generator-column-size-indicator-hover-background)',
      color: 'var(--table-generator-column-size-indicator-hover-color)',
    },
  },
  '.table-generator-column-widths-row': {
    height: '20px',
    '& td': {
      lineHeight: '1',
    },
  },
})
