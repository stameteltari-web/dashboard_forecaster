/**
 * SCRATCHPAD DEBUGGER FOR MODAL DOWNLOAD
 * Use this script to debug why the download is not a PNG or failing.
 */

import html2canvas from 'html2canvas';

export async function debugCapture(elementId = 'doc_render_area') {
    const element = document.getElementById(elementId);
    if (!element) {
        console.error('Element not found:', elementId);
        return;
    }

    console.log('--- START DEBUG CAPTURE ---');
    console.log('Target element:', element);
    console.log('Bounding box:', element.getBoundingClientRect());

    try {
        const canvas = await html2canvas(element, {
            scale: 2,
            useCORS: true,
            logging: true,
            backgroundColor: '#ffffff'
        });

        console.log('Canvas generated:', canvas);
        console.log('Size:', canvas.width, 'x', canvas.height);

        const dataUrl = canvas.toDataURL('image/png');
        console.log('DataURL prefix:', dataUrl.substring(0, 50));
        console.log('DataURL total length:', dataUrl.length);

        if (dataUrl.startsWith('data:image/gif')) {
            console.error('CRITICAL: Canvas returned a GIF instead of a PNG!');
        }

        const link = document.createElement('a');
        link.href = dataUrl;
        link.download = 'debug_test.png';
        document.body.appendChild(link);
        link.click();
        document.body.removeChild(link);
        
        console.log('--- DEBUG CAPTURE FINISHED ---');
    } catch (err) {
        console.error('Capture failed:', err);
    }
}
