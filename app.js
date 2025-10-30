class MarketOIAnalysis {
    constructor() {
        this.data = {};
        this.dates = ['14040726', '14040727', '14040728', '14040729', '14040730', '14040803', '14040804', '14040805', '14040806'];
        this.chart = null;
        this.maxDisplayDays = 21;
    }

    async init() {
        try {
            await this.loadAllData();
            this.calculateMarketOI();
            this.renderChart();
            this.updateStats();
            this.addTooltips();
        } catch (error) {
            console.error('خطا در اجرای برنامه:', error);
        }
    }

    async loadAllData() {
        for (const date of this.dates) {
            try {
                const response = await fetch(`processed_data_${date}.json`);
                if (!response.ok) {
                    throw new Error(`HTTP error! status: ${response.status}`);
                }
                const jsonData = await response.json();
                this.data[date] = jsonData;
                console.log(`✅ ${date}: ${jsonData.length} نماد بارگذاری شد`);
            } catch (error) {
                console.error(`❌ خطا در بارگذاری ${date}:`, error);
            }
        }
    }

    getDisplayDates() {
        if (this.dates.length > this.maxDisplayDays) {
            return this.dates.slice(-this.maxDisplayDays);
        }
        return this.dates;
    }

    calculateMarketOI() {
        this.marketOI = {};

        for (const date of this.dates) {
            if (!this.data[date]) continue;

            let totalBuyOI = 0;
            let totalSellOI = 0;
            let totalWeight = 0;
            let validSymbols = 0;

            const filteredData = this.data[date].filter(item => {
                return item.volume_7days >= (0.6 * item.monthly_volume);
            });

            filteredData.forEach(item => {
                const weight = item.volume_7days;

                // محاسبه OI خرید
                let buyOI = 0;
                if (item.buy_ratio < 1) {
                    buyOI = (1 - item.buy_ratio) * weight;
                } else {
                    buyOI = -(item.buy_ratio - 1) * weight;
                }

                // محاسبه OI فروش
                let sellOI = 0;
                if (item.sell_ratio > 1) {
                    sellOI = (item.sell_ratio - 1) * weight;
                } else {
                    sellOI = -(1 - item.sell_ratio) * weight;
                }

                totalBuyOI += buyOI;
                totalSellOI += sellOI;
                totalWeight += weight;
                validSymbols++;
            });

            if (totalWeight > 0) {
                this.marketOI[date] = {
                    buyOI: totalBuyOI / totalWeight,
                    sellOI: totalSellOI / totalWeight,
                    netOI: (totalBuyOI - totalSellOI) / totalWeight, // تغییر فرمول به تفریق
                    symbolCount: validSymbols,
                    totalSymbols: this.data[date].length,
                    filteredSymbols: filteredData.length,
                    totalVolume: totalWeight
                };
            }
        }
    }

    calculateMovingAverage(data, period) {
        const result = [];
        for (let i = 0; i < data.length; i++) {
            if (i < period - 1) {
                result.push(null);
            } else {
                let sum = 0;
                for (let j = 0; j < period; j++) {
                    sum += data[i - j];
                }
                result.push(sum / period);
            }
        }
        return result;
    }

    renderChart() {
        const canvas = document.getElementById('oiChart');
        if (!canvas) return;

        const ctx = canvas.getContext('2d');
        const displayDates = this.getDisplayDates();

        const labels = displayDates.map(d => this.formatDate(d));
        const buyData = displayDates.map(d => this.marketOI[d]?.buyOI || 0);
        const sellData = displayDates.map(d => this.marketOI[d]?.sellOI || 0);
        const netData = displayDates.map(d => this.marketOI[d]?.netOI || 0);

        // محاسبه moving average
        const maPeriod = Math.max(2, Math.floor(displayDates.length / 2));
        const trendData = this.calculateMovingAverage(netData, maPeriod);

        // رنگ نقاط بر اساس مقدار منفی یا مثبت
        const pointColors = netData.map(value => 
            value < 0 ? 'rgba(34, 197, 94, 1)' : 'rgba(239, 68, 68, 1)'
        );

        this.chart = new Chart(ctx, {
            type: 'bar',
            data: {
                labels: labels,
                datasets: [
                    {
                        label: 'خط روند (MA ' + maPeriod + ')',
                        data: trendData,
                        type: 'line',
                        borderColor: 'rgba(156, 163, 175, 0.8)',
                        borderWidth: 2,
                        borderDash: [5, 5],
                        pointRadius: 0,
                        tension: 0.3,
                        fill: false,
                        order: 0  // کاملاً در پشت
                    },
                    {
                        label: 'خالص OI',
                        data: netData,
                        type: 'line',
                        borderColor: 'rgba(251, 191, 36, 1)',
                        backgroundColor: 'transparent',
                        borderWidth: 3,
                        pointRadius: 6,
                        pointBackgroundColor: pointColors,
                        pointBorderColor: pointColors,
                        pointBorderWidth: 2,
                        tension: 0.2,
                        order: 1  // در وسط
                    },
                    {
                        label: 'OI خرید',
                        data: buyData,
                        backgroundColor: 'rgba(34, 197, 94, 0.7)',
                        borderColor: 'rgba(34, 197, 94, 1)',
                        borderWidth: 2,
                        borderRadius: 8,
                        barThickness: displayDates.length > 10 ? 25 : 40,
                        order: 2  // در جلو
                    },
                    {
                        label: 'OI فروش',
                        data: sellData,
                        backgroundColor: 'rgba(239, 68, 68, 0.7)',
                        borderColor: 'rgba(239, 68, 68, 1)',
                        borderWidth: 2,
                        borderRadius: 8,
                        barThickness: displayDates.length > 10 ? 25 : 40,
                        order: 2  // در جلو
                    }
                ]
            },
            options: {
                responsive: true,
                maintainAspectRatio: false,
                interaction: {
                    mode: 'index',
                    intersect: false
                },
                plugins: {
                    legend: {
                        display: true,
                        position: 'top',
                        labels: {
                            font: { size: 14 },
                            padding: 15,
                            usePointStyle: true
                        }
                    },
                    tooltip: {
                        backgroundColor: 'rgba(0,0,0,0.8)',
                        padding: 12,
                        displayColors: true,
                        callbacks: {
                            label: function(context) {
                                let label = context.dataset.label || '';
                                if (label) {
                                    label += ': ';
                                }
                                
                                const value = context.parsed.y;
                                label += value.toFixed(3);
                                
                                // اضافه کردن توضیحات
                                if (context.dataset.label === 'خالص OI') {
                                    if (value < 0) {
                                        label += ' (خرید غالب ✅)';
                                    } else {
                                        label += ' (فروش غالب ❌)';
                                    }
                                }
                                
                                return label;
                            },
                            afterLabel: function(context) {
                                const date = displayDates[context.dataIndex];
                                const data = this.marketOI[date];
                                if (data && context.datasetIndex === 0) {
                                    return `تعداد نماد: ${data.filteredSymbols} از ${data.totalSymbols}`;
                                }
                            }.bind(this)
                        }
                    }
                },
                scales: {
                    x: {
                        grid: { 
                            color: 'rgba(107, 114, 128, 0.1)',
                            display: true
                        },
                        ticks: {
                            font: { size: displayDates.length > 15 ? 10 : 12 },
                            color: '#6B7280',
                            maxRotation: 45,
                            minRotation: displayDates.length > 10 ? 45 : 0
                        }
                    },
                    y: {
                        grid: { 
                            color: 'rgba(107, 114, 128, 0.1)',
                            display: true
                        },
                        ticks: {
                            font: { size: 12 },
                            color: '#6B7280',
                            callback: function(value) {
                                return value.toFixed(2);
                            }
                        },
                        title: {
                            display: true,
                            text: 'Open Interest (میانگین وزنی)',
                            font: { size: 14 }
                        }
                    }
                }
            }
        });
    }

    addTooltips() {
        const displayDates = this.getDisplayDates();
        const lastDate = displayDates[displayDates.length - 1];
        const lastOI = this.marketOI[lastDate];
        
        if (!lastOI) return;

        const tooltipData = {
            'buyOI': `📊 راهنمای OI خرید:\n━━━━━━━━━━━━━━━\n• مقدار فعلی: ${lastOI.buyOI.toFixed(3)}\n\n✅ منفی = پول هوشمند خریدار\n❌ مثبت = پول هوشمند فروشنده`,
            'sellOI': `📊 راهنمای OI فروش:\n━━━━━━━━━━━━━━━\n• مقدار فعلی: ${lastOI.sellOI.toFixed(3)}\n\n✅ مثبت = حقیقی‌ها فروشنده نیستند\n❌ منفی = فشار فروش حقیقی‌ها`,
            'netOI': `📊 راهنمای OI خالص:\n━━━━━━━━━━━━━━━\n• مقدار فعلی: ${lastOI.netOI.toFixed(3)}\n• فرمول: OI خرید - OI فروش\n\n✅ منفی = خریداران قوی‌تر\n❌ مثبت = فروشندگان قوی‌تر`,
            'trend': `📊 راهنمای روند:\n━━━━━━━━━━━━━━━\n• بازه: ${displayDates.length} روز\n• مقایسه میانگین با وضعیت فعلی`
        };

        // اضافه کردن tooltip به کارت‌ها
        const statCards = document.querySelectorAll('.stat-card');
        statCards.forEach((card, index) => {
            const keys = Object.keys(tooltipData);
            if (keys[index]) {
                card.setAttribute('title', tooltipData[keys[index]]);
            }
        });
    }

    updateStats() {
        const displayDates = this.getDisplayDates();
        const lastDate = displayDates[displayDates.length - 1];
        const firstDate = displayDates[0];
        const lastOI = this.marketOI[lastDate];
        const firstOI = this.marketOI[firstDate];

        if (lastOI && firstOI) {
            // OI خرید
            document.getElementById('buyOI').textContent = lastOI.buyOI.toFixed(3);
            const buyChange = ((lastOI.buyOI - firstOI.buyOI) / Math.abs(firstOI.buyOI || 1) * 100);
            document.getElementById('buyChange').textContent = 
                `${buyChange < 0 ? '📈' : '📉'} ${Math.abs(buyChange).toFixed(1)}%`;
            document.getElementById('buyChange').className = 
                `stat-change ${buyChange < 0 ? 'positive' : 'negative'}`;

            // OI فروش  
            document.getElementById('sellOI').textContent = lastOI.sellOI.toFixed(3);
            const sellChange = ((lastOI.sellOI - firstOI.sellOI) / Math.abs(firstOI.sellOI || 1) * 100);
            document.getElementById('sellChange').textContent = 
                `${sellChange > 0 ? '📈' : '📉'} ${Math.abs(sellChange).toFixed(1)}%`;
            document.getElementById('sellChange').className = 
                `stat-change ${sellChange > 0 ? 'positive' : 'negative'}`;

            // خالص OI
            document.getElementById('netOI').textContent = lastOI.netOI.toFixed(3);
            const netChange = ((lastOI.netOI - firstOI.netOI) / Math.abs(firstOI.netOI || 1) * 100);
            document.getElementById('netChange').textContent = 
                `${netChange < 0 ? '📈' : '📉'} ${Math.abs(netChange).toFixed(1)}%`;
            document.getElementById('netChange').className = 
                `stat-change ${lastOI.netOI < 0 ? 'positive' : 'negative'}`;

            // روند کلی
            const trend = this.analyzeTrend();
            document.getElementById('trend').textContent = trend.text;
            document.getElementById('trend').className = `stat-value ${trend.class}`;
            document.getElementById('trendInfo').textContent = `بر اساس ${displayDates.length}
			}
روز اخیر`;


}

analyzeTrend() {

const displayDates = this.getDisplayDates();

const values = displayDates.map(d => this.marketOI[d]?.netOI || 0);

const lastValue = values[values.length - 1];

const avgValue = values.reduce((a, b) => a + b, 0) / values.length;

const firstHalf = values.slice(0, Math.floor(values.length / 2));

const secondHalf = values.slice(Math.floor(values.length / 2));

const trendSlope = (secondHalf.reduce((a, b) => a + b, 0) / secondHalf.length) -

(firstHalf.reduce((a, b) => a + b, 0) / firstHalf.length);

if (lastValue > 0.05 && trendSlope > 0.02) {

return { text: ‘🚀 صعودی قوی’, class: ‘positive’ };

} else if (lastValue > 0 || (avgValue > 0 && trendSlope > 0)) {

return { text: ‘📈 صعودی’, class: ‘positive’ };

} else if (Math.abs(lastValue) < 0.02 && Math.abs(trendSlope) < 0.01) {

return { text: ‘➖ خنثی’, class: ‘’ };

} else if (lastValue < -0.05 && trendSlope < -0.02) {

return { text: ‘💥 نزولی شدید’, class: ‘negative’ };

} else {

return { text: ‘📉 نزولی’, class: ‘negative’ };

}

}

formatDate(dateStr) {

return (dateStr.length === 8)

? ${dateStr.slice(4, 6)}/${dateStr.slice(6, 8)}

: dateStr;

}

}

document.addEventListener(‘DOMContentLoaded’, () => {

const analysis = new MarketOIAnalysis();

analysis.init();

});