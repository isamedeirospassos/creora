import * as React from 'react'
import { cn } from '@/lib/utils'

export interface KanbanColumn {
  id: string
  label: string
}

interface KanbanBoardProps<T extends { id: string }> {
  columns: KanbanColumn[]
  items: T[]
  getColumnId: (item: T) => string
  renderCard: (item: T) => React.ReactNode
  onMove: (item: T, columnId: string) => void
}

/** Kanban com arrastar e soltar (desktop). No celular, cada card tem um seletor de status. */
export function KanbanBoard<T extends { id: string }>({
  columns,
  items,
  getColumnId,
  renderCard,
  onMove,
}: KanbanBoardProps<T>) {
  const [overColumn, setOverColumn] = React.useState<string | null>(null)

  return (
    <div className="-mx-5 overflow-x-auto px-5 pb-3 sm:-mx-8 sm:px-8 lg:mx-0 lg:px-0">
      <div className="flex min-w-max gap-3.5">
        {columns.map((col) => {
          const colItems = items.filter((i) => getColumnId(i) === col.id)
          return (
            <div
              key={col.id}
              onDragOver={(e) => {
                e.preventDefault()
                setOverColumn(col.id)
              }}
              onDragLeave={() => setOverColumn((c) => (c === col.id ? null : c))}
              onDrop={(e) => {
                e.preventDefault()
                setOverColumn(null)
                const id = e.dataTransfer.getData('text/plain')
                const item = items.find((i) => i.id === id)
                if (item && getColumnId(item) !== col.id) onMove(item, col.id)
              }}
              className={cn(
                'flex w-72 shrink-0 flex-col rounded-2xl border border-creora-border bg-creora-bg/70 p-2.5 transition-colors',
                overColumn === col.id && 'border-creora-purple/50 bg-creora-lilac-light/40'
              )}
            >
              <div className="flex items-center justify-between px-1.5 pb-2.5 pt-1">
                <h4 className="font-heading text-xs font-semibold text-creora-text">
                  {col.label}
                </h4>
                <span className="rounded-full bg-white px-2 py-0.5 text-[11px] font-medium text-creora-muted">
                  {colItems.length}
                </span>
              </div>

              <div className="flex min-h-16 flex-1 flex-col gap-2.5">
                {colItems.length === 0 && (
                  <p className="rounded-xl border border-dashed border-creora-border px-3 py-5 text-center text-[11px] text-creora-muted">
                    Arraste cards para cá
                  </p>
                )}
                {colItems.map((item) => (
                  <div
                    key={item.id}
                    draggable
                    onDragStart={(e) => {
                      e.dataTransfer.setData('text/plain', item.id)
                      e.dataTransfer.effectAllowed = 'move'
                    }}
                    className="cursor-grab active:cursor-grabbing"
                  >
                    {renderCard(item)}
                  </div>
                ))}
              </div>
            </div>
          )
        })}
      </div>
    </div>
  )
}
