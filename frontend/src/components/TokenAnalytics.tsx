import { useState, useEffect, useRef, useCallback } from 'react';
import * as d3 from 'd3';
import type { TokenAnalysisResponse } from '../types';
import { getTokenAnalysis } from '../api/client';

interface TokenAnalyticsProps {
  traceId: string;
}

export default function TokenAnalytics({ traceId }: TokenAnalyticsProps) {
  const [data, setData] = useState<TokenAnalysisResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const lineChartRef = useRef<SVGSVGElement>(null);
  const barChartRef = useRef<SVGSVGElement>(null);

  useEffect(() => {
    let mounted = true;
    setLoading(true);
    getTokenAnalysis(traceId)
      .then((result) => { if (mounted) setData(result); })
      .catch((err) => { if (mounted) setError(err.message); })
      .finally(() => { if (mounted) setLoading(false); });
    return () => { mounted = false; };
  }, [traceId]);

  const renderLineChart = useCallback(() => {
    if (!data || !lineChartRef.current) return;
    const container = lineChartRef.current.parentElement;
    if (!container) return;

    const width = container.clientWidth;
    const height = 250;
    const margin = { top: 20, right: 20, bottom: 40, left: 50 };
    const innerWidth = width - margin.left - margin.right;
    const innerHeight = height - margin.top - margin.bottom;

    const svg = d3.select(lineChartRef.current);
    svg.selectAll('*').remove();
    svg.attr('width', width).attr('height', height);

    const g = svg.append('g').attr('transform', `translate(${margin.left},${margin.top})`);

    const turns = data.per_turn;
    if (turns.length === 0) return;

    const xScale = d3.scaleLinear()
      .domain(d3.extent(turns, (d) => d.turn) as [number, number])
      .range([0, innerWidth]);

    const maxY = d3.max(turns, (d) => d.total) || 1;
    const yScale = d3.scaleLinear().domain([0, maxY * 1.1]).range([innerHeight, 0]);

    const line = d3.line<{ turn: number; total: number }>()
      .x((d) => xScale(d.turn))
      .y((d) => yScale(d.total))
      .curve(d3.curveMonotoneX);

    // Area fill
    const area = d3.area<{ turn: number; total: number }>()
      .x((d) => xScale(d.turn))
      .y0(innerHeight)
      .y1((d) => yScale(d.total))
      .curve(d3.curveMonotoneX);

    g.append('path')
      .datum(turns)
      .attr('d', area)
      .attr('fill', '#3b82f6')
      .attr('opacity', 0.1);

    g.append('path')
      .datum(turns)
      .attr('d', line)
      .attr('fill', 'none')
      .attr('stroke', '#3b82f6')
      .attr('stroke-width', 2);

    // Dots
    g.selectAll('.dot')
      .data(turns)
      .enter()
      .append('circle')
      .attr('class', 'dot')
      .attr('cx', (d) => xScale(d.turn))
      .attr('cy', (d) => yScale(d.total))
      .attr('r', 4)
      .attr('fill', '#3b82f6')
      .attr('stroke', '#fff')
      .attr('stroke-width', 2);

    // Axes
    g.append('g').call(d3.axisLeft(yScale).ticks(5));
    g.append('g')
      .attr('transform', `translate(0,${innerHeight})`)
      .call(d3.axisBottom(xScale).tickFormat((d) => `T${d}`));
  }, [data]);

  const renderBarChart = useCallback(() => {
    if (!data || !barChartRef.current) return;
    const container = barChartRef.current.parentElement;
    if (!container) return;

    const width = container.clientWidth;
    const height = 250;
    const margin = { top: 20, right: 20, bottom: 40, left: 50 };
    const innerWidth = width - margin.left - margin.right;
    const innerHeight = height - margin.top - margin.bottom;

    const svg = d3.select(barChartRef.current);
    svg.selectAll('*').remove();
    svg.attr('width', width).attr('height', height);

    const g = svg.append('g').attr('transform', `translate(${margin.left},${margin.top})`);

    const summary = [
      { label: 'Input', value: data.total_tokens_input, color: '#3b82f6' },
      { label: 'Output', value: data.total_tokens_output, color: '#22c55e' },
      { label: 'Saved by Compaction', value: data.tokens_saved_by_compaction, color: '#eab308' },
    ];

    const xScale = d3.scaleBand()
      .domain(summary.map((d) => d.label))
      .range([0, innerWidth])
      .padding(0.3);

    const maxVal = d3.max(summary, (d) => d.value) || 1;
    const yScale = d3.scaleLinear().domain([0, maxVal * 1.1]).range([innerHeight, 0]);

    g.selectAll('.bar')
      .data(summary)
      .enter()
      .append('rect')
      .attr('x', (d) => xScale(d.label)!)
      .attr('width', xScale.bandwidth())
      .attr('y', (d) => yScale(d.value))
      .attr('height', (d) => innerHeight - yScale(d.value))
      .attr('fill', (d) => d.color)
      .attr('rx', 4);

    g.selectAll('.label')
      .data(summary)
      .enter()
      .append('text')
      .attr('x', (d) => xScale(d.label)! + xScale.bandwidth() / 2)
      .attr('y', (d) => yScale(d.value) - 5)
      .attr('text-anchor', 'middle')
      .attr('font-size', '11px')
      .attr('fill', '#666')
      .text((d) => d.value.toLocaleString());

    g.append('g').call(d3.axisLeft(yScale).ticks(5));
    g.append('g')
      .attr('transform', `translate(0,${innerHeight})`)
      .call(d3.axisBottom(xScale));
  }, [data]);

  useEffect(() => { renderLineChart(); }, [renderLineChart]);
  useEffect(() => { renderBarChart(); }, [renderBarChart]);

  if (loading) return <div className="text-gray-500 py-8 text-center">Analyzing tokens...</div>;
  if (error) return <div className="text-red-500 py-8 text-center">{error}</div>;
  if (!data) return <div className="text-gray-500 py-8 text-center">No data</div>;

  return (
    <div className="space-y-6">
      {/* Summary Stats */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
        <div className="p-4 bg-blue-50 rounded-lg border border-blue-200">
          <p className="text-xs text-blue-600 font-medium uppercase">Total Input</p>
          <p className="text-2xl font-bold text-blue-900">{data.total_tokens_input.toLocaleString()}</p>
          <p className="text-xs text-blue-500">tokens</p>
        </div>
        <div className="p-4 bg-green-50 rounded-lg border border-green-200">
          <p className="text-xs text-green-600 font-medium uppercase">Total Output</p>
          <p className="text-2xl font-bold text-green-900">{data.total_tokens_output.toLocaleString()}</p>
          <p className="text-xs text-green-500">tokens</p>
        </div>
        <div className="p-4 bg-yellow-50 rounded-lg border border-yellow-200">
          <p className="text-xs text-yellow-600 font-medium uppercase">Saved by Compaction</p>
          <p className="text-2xl font-bold text-yellow-900">{data.tokens_saved_by_compaction.toLocaleString()}</p>
          <p className="text-xs text-yellow-500">tokens</p>
        </div>
        <div className="p-4 bg-purple-50 rounded-lg border border-purple-200">
          <p className="text-xs text-purple-600 font-medium uppercase">Compression Ratio</p>
          <p className="text-2xl font-bold text-purple-900">{(data.compression_ratio * 100).toFixed(1)}%</p>
          <p className="text-xs text-purple-500">of total saved</p>
        </div>
      </div>

      {/* Token Usage Over Time - Line Chart */}
      <div className="p-4 bg-white rounded-lg border border-gray-200">
        <h3 className="text-sm font-semibold text-gray-700 mb-3">Token Usage Over Time</h3>
        <svg ref={lineChartRef} className="w-full" style={{ minHeight: 260 }} />
      </div>

      {/* Token Breakdown - Bar Chart */}
      <div className="p-4 bg-white rounded-lg border border-gray-200">
        <h3 className="text-sm font-semibold text-gray-700 mb-3">Token Breakdown by Type</h3>
        <svg ref={barChartRef} className="w-full" style={{ minHeight: 260 }} />
      </div>

      {/* Cost Estimate */}
      <div className="p-4 bg-white rounded-lg border border-gray-200">
        <h3 className="text-sm font-semibold text-gray-700 mb-3">💰 Cost Estimate</h3>
        <div className="grid grid-cols-3 gap-4">
          <div className="p-3 bg-gray-50 rounded">
            <p className="text-xs text-gray-500">Input Cost ($3/M tokens)</p>
            <p className="text-lg font-bold text-gray-900">${data.estimated_input_cost.toFixed(4)}</p>
          </div>
          <div className="p-3 bg-gray-50 rounded">
            <p className="text-xs text-gray-500">Output Cost ($15/M tokens)</p>
            <p className="text-lg font-bold text-gray-900">${data.estimated_output_cost.toFixed(4)}</p>
          </div>
          <div className="p-3 bg-blue-50 rounded">
            <p className="text-xs text-blue-500">Total Cost</p>
            <p className="text-lg font-bold text-blue-900">${(data.estimated_input_cost + data.estimated_output_cost).toFixed(4)}</p>
          </div>
        </div>
        <p className="text-xs text-gray-400 mt-2">
          Based on rates: $3 per million input tokens, $15 per million output tokens (Claude Sonnet 4)
        </p>
      </div>
    </div>
  );
}