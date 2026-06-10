import { useState, useEffect, useRef, useCallback } from 'react';
import * as d3 from 'd3';
import type { TurnData, TimelineResponse } from '../types';
import { getTimeline } from '../api/client';
import { useD3 } from '../hooks/useD3';

interface ContextTimelineProps {
  traceId: string;
}

export default function ContextTimeline({ traceId }: ContextTimelineProps) {
  const [data, setData] = useState<TimelineResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [selectedTurn, setSelectedTurn] = useState<number | null>(null);
  const [tooltip, setTooltip] = useState<{ x: number; y: number; info: TurnData } | null>(null);
  const svgRef = useRef<SVGSVGElement>(null);

  useEffect(() => {
    setLoading(true);
    getTimeline(traceId)
      .then(setData)
      .catch((err) => setError(err.message))
      .finally(() => setLoading(false));
  }, [traceId]);

  const renderChart = useCallback(() => {
    if (!data || !svgRef.current) return;

    const container = svgRef.current.parentElement;
    if (!container) return;

    const width = container.clientWidth;
    const height = 400;
    const margin = { top: 20, right: 20, bottom: 50, left: 60 };
    const innerWidth = width - margin.left - margin.right;
    const innerHeight = height - margin.top - margin.bottom;

    const svg = d3.select(svgRef.current);
    svg.selectAll('*').remove();
    svg.attr('width', width).attr('height', height);

    const g = svg.append('g').attr('transform', `translate(${margin.left},${margin.top})`);

    const turns = data.turns;
    if (turns.length === 0) {
      g.append('text')
        .attr('x', innerWidth / 2)
        .attr('y', innerHeight / 2)
        .attr('text-anchor', 'middle')
        .text('No timeline data available');
      return;
    }

    const xScale = d3
      .scaleBand()
      .domain(turns.map((d) => String(d.turn_number)))
      .range([0, innerWidth])
      .padding(0.2);

    const maxY = d3.max(turns, (d) => d.total_tokens + d.dropped_tokens) || 1;
    const yScale = d3.scaleLinear().domain([0, maxY * 1.1]).range([innerHeight, 0]);

    // Stack data for green (retained), yellow (summarized), red (dropped)
    const stacked = turns.map((d) => ({
      turn_number: d.turn_number,
      retained: d.retained_label === 'retained' ? d.total_tokens - d.dropped_tokens : 0,
      summarized: d.retained_label === 'summarized' ? d.total_tokens - d.dropped_tokens : 0,
      dropped: d.dropped_tokens,
    }));

    // Color scheme
    const colorMap: Record<string, string> = {
      retained: '#22c55e',
      summarized: '#eab308',
      dropped: '#ef4444',
    };

    const categories = ['retained', 'summarized', 'dropped'];
    let y0: Record<string, number> = {};

    categories.forEach((cat) => {
      const bars = g
        .selectAll(`.bar-${cat}`)
        .data(turns)
        .enter()
        .append('rect')
        .attr('class', `bar-${cat}`)
        .attr('x', (d) => xScale(String(d.turn_number))!)
        .attr('width', xScale.bandwidth())
        .attr('y', (d) => {
          const base = cat === 'retained' ? 0 : d.retained_label === 'summarized' ? 0 : 0;
          // Calculate stacking
          const retainedH = d.retained_label === 'retained' ? d.total_tokens - d.dropped_tokens : 0;
          const summarizedH = d.retained_label === 'summarized' ? d.total_tokens - d.dropped_tokens : 0;
          const droppedH = d.dropped_tokens;

          if (cat === 'retained') return yScale(retainedH);
          if (cat === 'summarized') return yScale(retainedH + summarizedH);
          return yScale(retainedH + summarizedH + droppedH);
        })
        .attr('height', (d) => {
          let h = 0;
          if (cat === 'retained' && d.retained_label === 'retained') h = d.total_tokens - d.dropped_tokens;
          else if (cat === 'summarized' && d.retained_label === 'summarized') h = d.total_tokens - d.dropped_tokens;
          else if (cat === 'dropped') h = d.dropped_tokens;
          return innerHeight - yScale(h);
        })
        .attr('fill', colorMap[cat])
        .attr('opacity', (d) => {
          if (selectedTurn === null) return 0.85;
          return d.turn_number === selectedTurn ? 1 : 0.4;
        })
        .attr('cursor', 'pointer');

      // Events
      bars
        .on('mouseenter', (event: MouseEvent, d) => {
          const rect = svgRef.current!.getBoundingClientRect();
          setTooltip({
            x: event.clientX - rect.left,
            y: event.clientY - rect.top - 10,
            info: d,
          });
        })
        .on('mouseleave', () => setTooltip(null))
        .on('click', (_event: MouseEvent, d) => {
          setSelectedTurn(selectedTurn === d.turn_number ? null : d.turn_number);
        });
    });

    // Axes
    g.append('g')
      .call(d3.axisLeft(yScale).ticks(6))
      .append('text')
      .attr('x', -40)
      .attr('y', 10)
      .attr('fill', '#666')
      .attr('font-size', '12px')
      .text('Tokens');

    g.append('g')
      .attr('transform', `translate(0,${innerHeight})`)
      .call(d3.axisBottom(xScale).tickFormat((d) => `T${d}`))
      .append('text')
      .attr('x', innerWidth / 2)
      .attr('y', 40)
      .attr('fill', '#666')
      .attr('font-size', '12px')
      .attr('text-anchor', 'middle')
      .text('Turn Number');

    // Legend
    const legend = svg
      .append('g')
      .attr('transform', `translate(${width - 150}, 10)`);

    const legendItems = [
      { label: 'Retained', color: '#22c55e' },
      { label: 'Summarized', color: '#eab308' },
      { label: 'Dropped', color: '#ef4444' },
    ];

    legendItems.forEach((item, i) => {
      const lg = legend.append('g').attr('transform', `translate(0, ${i * 20})`);
      lg.append('rect').attr('width', 12).attr('height', 12).attr('fill', item.color);
      lg.append('text')
        .attr('x', 18)
        .attr('y', 10)
        .attr('font-size', '12px')
        .attr('fill', '#666')
        .text(item.label);
    });
  }, [data, selectedTurn]);

  useEffect(() => {
    renderChart();
  }, [renderChart]);

  if (loading) return <div className="text-gray-500 py-8 text-center">Loading timeline...</div>;
  if (error) return <div className="text-red-500 py-8 text-center">{error}</div>;
  if (!data) return <div className="text-gray-500 py-8 text-center">No data</div>;

  return (
    <div className="relative">
      <div className="overflow-x-auto">
        <svg ref={svgRef} className="w-full" style={{ minHeight: 420 }} />
      </div>

      {tooltip && (
        <div
          className="absolute bg-gray-900 text-white text-xs px-3 py-2 rounded shadow-lg pointer-events-none z-50"
          style={{ left: tooltip.x, top: tooltip.y }}
        >
          <p className="font-semibold">Turn {tooltip.info.turn_number}</p>
          <p>Total: {tooltip.info.total_tokens} tokens</p>
          <p>Dropped: {tooltip.info.dropped_tokens} tokens</p>
          <p>Status: {tooltip.info.retained_label}</p>
        </div>
      )}

      {selectedTurn !== null && (
        <div className="mt-4 p-4 bg-blue-50 rounded-lg border border-blue-200">
          <p className="text-sm text-blue-800">
            <strong>Turn {selectedTurn} selected</strong> — {data.turns.find(t => t.turn_number === selectedTurn)?.total_tokens ?? 0} total tokens,
            status: {data.turns.find(t => t.turn_number === selectedTurn)?.retained_label ?? 'unknown'}
          </p>
        </div>
      )}
    </div>
  );
}