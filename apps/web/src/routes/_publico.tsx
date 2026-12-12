import { createFileRoute } from '@tanstack/react-router'
import { LayoutPublico } from '@/components/layout/layout-publico'

export const Route = createFileRoute('/_publico')({ component: LayoutPublico })
