import { EditorView } from '@codemirror/view'

export const tableGeneratorTheme = EditorView.baseTheme({
  '&dark .table-generator': {
    '--table-generator-active-border-color': '#fff',
    '--table-generator-divider-color': 'rgba(125,125,125,0.3)',
    '--table-generator-dropdown-divider-color': 'rgba(125,125,125,0.3)',
    '--table-generator-focus-border-color': '#5d7498',
    '--table-generator-inactive-border-color': 'rgba(255, 255, 255, 0.14)',
    '--table-generator-selected-background-color': '#ffffff2a',
    '--table-generator-selector-background-color': '#777',
    '--table-generator-selector-hover-color': '#3265b2',
    '--table-generator-toolbar-background': '#2c3645',
    '--table-generator-toolbar-button-active-background':
      'rgba(125, 125, 125, 0.4)',
    '--table-generator-toolbar-button-color': '#fff',
    '--table-generator-toolbar-button-hover-background':
      'rgba(125, 125, 125, 0.2)',
    '--table-generator-toolbar-dropdown-border-color': 'rgba(125,125,125,0.3)',
    '--table-generator-toolbar-dropdown-disabled-background':
      'rgba(125,125,125,0.3)',
    '--table-generator-toolbar-dropdown-disabled-color': '#999',
    '--table-generator-toolbar-dropdown-active-background': 'var(--green-10)',
    '--table-generator-toolbar-dropdown-active-color': 'var(--green-70)',
    '--table-generator-toolbar-dropdown-active-hover-background':
      'var(--green-10)',
    '--table-generator-toolbar-dropdown-active-active-background':
      'var(--green-20)',
    '--table-generator-toolbar-shadow-color': '#1e253029',
    '--table-generator-error-background': '#2c3645',
    '--table-generator-error-color': '#fff',
    '--table-generator-error-border-color': '#677283',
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
    '--table-generator-dropdown-divider-color':
      'var(--vscode-panel-border, #e5e5e5)',
    '--table-generator-focus-border-color':
      'var(--vscode-focusBorder, #007fd4)',
    '--table-generator-inactive-border-color': '#e4e4e4',
    '--table-generator-selected-background-color':
      'var(--vscode-editor-selectionBackground, rgba(0, 122, 204, 0.2))',
    '--table-generator-selector-background-color':
      'var(--vscode-disabledForeground, #999)',
    '--table-generator-selector-hover-color': '#3265b2',
    '--table-generator-toolbar-background': '#fff',
    '--table-generator-toolbar-button-active-background':
      'rgba(47, 58, 76, 0.16)',
    '--table-generator-toolbar-button-color':
      'var(--vscode-editorWidget-foreground, #333)',
    '--table-generator-toolbar-button-hover-background':
      'rgba(47, 58, 76, 0.08)',
    '--table-generator-toolbar-dropdown-border-color':
      'var(--vscode-dropdown-border, #cecece)',
    '--table-generator-toolbar-dropdown-disabled-background': '#f2f2f2',
    '--table-generator-toolbar-dropdown-disabled-color':
      'var(--vscode-disabledForeground, #999)',
    '--table-generator-toolbar-dropdown-active-background':
      'var(--vscode-list-activeSelectionBackground, #0078d4)',
    '--table-generator-toolbar-dropdown-active-color':
      'var(--vscode-list-activeSelectionForeground, #fff)',
    '--table-generator-toolbar-dropdown-active-hover-background':
      'var(--vscode-list-activeSelectionBackground, #0078d4)',
    '--table-generator-toolbar-dropdown-active-active-background':
      'var(--vscode-list-activeSelectionBackground, #0078d4)',
    '--table-generator-toolbar-shadow-color': '#1e253029',
    '--table-generator-error-background': '#F1F4F9',
    '--table-generator-error-color': 'black',
    '--table-generator-error-border-color': '#C3D0E3',
    '--table-generator-column-size-indicator-background': '#E7E9EE',
    '--table-generator-column-size-indicator-hover-background': '#D7DADF',
    '--table-generator-column-size-indicator-color': 'black',
    '--table-generator-column-size-indicator-hover-color': 'black',
  },

  '.table-generator': {
    position: 'relative',
    '--table-generator-inactive-border-width': '1px',
    '--table-generator-active-border-width': '1px',
    '--table-generator-selector-handle-buffer': '12px',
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

    // Only as wide as the row handles.
    '& > thead > tr > td:first-child': {
      width: 'calc(var(--table-generator-selector-handle-buffer) + 8px)',
      padding: '0',
    },

    '& tr:hover > .row-selector::after': {
      opacity: '1',
    },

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

    '& .table-generator-selector-cell': {
      padding: '0',
      border: 'none !important',
      position: 'relative',
      cursor: 'pointer',

      '&.row-selector': {
        width: 'calc(var(--table-generator-selector-handle-buffer) + 8px)',

        '&::after': {
          width: '4px',
          bottom: '4px',
          height: 'calc(100% - 8px)',
        },
      },

      '&.column-selector': {
        height: 'calc(var(--table-generator-selector-handle-buffer) + 8px)',

        '&::after': {
          width: 'calc(100% - 8px)',
          height: '4px',
          right: '4px',
        },
      },

      '&::after': {
        content: '""',
        display: 'block',
        position: 'absolute',
        bottom: '8px',
        right: '8px',
        width: 'calc(100% - 8px)',
        height: 'calc(100% - 8px)',
        'background-color': 'var(--table-generator-selector-background-color)',
        'border-radius': '4px',
        opacity: '0',
      },

      '&:hover::after, &.hovered::after, &.fully-selected::after': {
        opacity: '1',
      },

      '&:hover::after': {
        'background-color': 'var(--table-generator-selector-hover-color)',
      },

      '&.fully-selected::after': {
        'background-color': 'var(--table-generator-selector-hover-color)',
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
    color: 'var(--table-generator-selector-background-color)',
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
      left: 'calc(var(--table-generator-selector-handle-buffer) + 8px)',
      right: '0',
      bottom: '0',
      height: '13px',
    },
    '&.add-column': {
      top: 'calc(var(--table-generator-selector-handle-buffer) + 8px)',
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

  '.table-generator-toolbar-dropdown-popover': {
    'max-width': '300px',
    background: 'var(--table-generator-toolbar-background) !important',
    'pointer-events': 'auto',

    '& .popover-content, & .popover-body': {
      padding: '0',
    },

    '& > .arrow, & > .popover-arrow': {
      display: 'none',
    },
  },

  '.table-generator-toolbar-dropdown-menu': {
    display: 'flex',
    'flex-direction': 'column',
    'min-width': '200px',
    padding: '4px',

    '& > button, & > span > button': {
      border: 'none',
      'box-shadow': 'none',
      background: 'transparent',
      'white-space': 'nowrap',
      color: 'var(--table-generator-toolbar-button-color)',
      'border-radius': '4px',
      'font-size': '13px',
      display: 'flex',
      'align-items': 'center',
      'justify-content': 'flex-start',
      'column-gap': '8px',
      'align-self': 'stretch',
      padding: '6px 8px',
      'font-family': 'var(--bs-body-font-family)',

      '& .table-generator-button-label': {
        'align-self': 'stretch',
        flex: '1 0 auto',
        'text-align': 'left',
      },

      '&.ol-cm-toolbar-dropdown-option-active': {
        'background-color':
          'var(--table-generator-toolbar-dropdown-active-background)',
        color: 'var(--table-generator-toolbar-dropdown-active-color)',
      },

      '&:hover, &:focus': {
        'background-color':
          'var(--table-generator-toolbar-button-hover-background)',
      },

      '&:active, &.active': {
        'background-color':
          'var(--table-generator-toolbar-button-active-background)',
      },

      '&.ol-cm-toolbar-dropdown-option-active:hover, &.ol-cm-toolbar-dropdown-option-active:focus':
        {
          'background-color':
            'var(--table-generator-toolbar-dropdown-active-hover-background)',
        },

      '&.ol-cm-toolbar-dropdown-option-active:active, &.ol-cm-toolbar-dropdown-option-active.active':
        {
          'background-color':
            'var(--table-generator-toolbar-dropdown-active-active-background)',
        },

      '&:hover, &:focus, &:active, &.active': {
        'box-shadow': 'none',
      },

      '&[aria-disabled="true"]': {
        '&:hover, &:focus, &:active, &.active': {
          'background-color': 'transparent',
        },
        color: 'var(--table-generator-toolbar-dropdown-disabled-color)',
      },
    },

    '& > hr': {
      background: 'var(--table-generator-dropdown-divider-color)',
      margin: '2px 8px',
      display: 'block',
      'box-sizing': 'content-box',
      border: '0',
      height: '1px',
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
