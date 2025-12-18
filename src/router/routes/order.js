'use strict';
var fs = require('fs')
module.exports = (app,db) => {
    //https://github.com/BRIKEV/express-jsdoc-swagger
    //Get all the beers available for ordering
    /**
     * GET /v1/order
     * @summary Use to list all available beer(Excessive Data Exposure)(PII Exposure/Oversharing)
     * @tags beer
     * @return {array<Beer>} 200 - success response - application/json
     */
    app.get('/v1/order', (req,res) =>{
        db.beer.findAll({include: "users"})
            .then(beer => {
                res.json(beer);
            });
    });
    /**
     * GET /v1/beer-pic/
     * @summary Get a picture of a beer (Path Traversal)
     * @note http://localhost:5000/v1/beer-pic/?picture=../.env
     * @param {string} picture.query.required picture identifier
     * @tags beer
     */

     app.get('/v1/beer-pic/', (req, res) => {
    // 1. Validate input exists
    const filename = req.query.picture;
    if (!filename) {
        return res.status(400).json({ error: 'Picture parameter is required' });
    }

    // 2. Prevent path traversal attacks - more comprehensive
    // Check for any directory traversal attempts
    const path = require('path');
    const normalized = path.normalize(filename);
    
    if (normalized !== filename || 
        filename.includes('..') || 
        filename.includes('/') || 
        filename.includes('\\')) {
        return res.status(400).json({ error: 'Invalid filename' });
    }

    // 3. Restrict to allowed image extensions
    const allowedExtensions = ['.jpg', '.jpeg', '.png', '.gif', '.webp'];
    const ext = path.extname(filename).toLowerCase();
    if (!allowedExtensions.includes(ext)) {
        return res.status(400).json({ 
            error: 'Invalid file type', 
            allowed: allowedExtensions 
        });
    }

    // 4. Use a filename whitelist or mapping instead of direct user input
    // This is the key fix: don't use user input in path.join()
    
    // Define a safe base directory
    const uploadsDir = path.resolve(__dirname, '../../../uploads');
    
    // Create a mapping or use only the basename
    const safeFilename = path.basename(filename); // Gets only the filename part
    
    // Construct path WITHOUT using user input in path.join
    const safePath = path.join(uploadsDir, safeFilename);
    
    // Additional safety: validate the constructed path
    const normalizedSafePath = path.normalize(safePath);
    
    // Ensure the path stays within uploads directory
    if (!normalizedSafePath.startsWith(uploadsDir)) {
        return res.status(400).json({ error: 'Invalid file path' });
    }

    // 5. Check if file exists
    const fs = require('fs');
    if (!fs.existsSync(normalizedSafePath)) {
        return res.status(404).json({ error: 'File not found' });
    }

    // 6. Read and send file
    fs.readFile(normalizedSafePath, (err, data) => {
        if (err) {
            console.error('File read error:', err);
            return res.status(500).json({ error: 'Error reading file' });
        }

        // Set content type
        const mimeTypes = {
            '.jpg': 'image/jpeg',
            '.jpeg': 'image/jpeg',
            '.png': 'image/png',
            '.gif': 'image/gif',
            '.webp': 'image/webp'
        };
        
        res.type(mimeTypes[ext] || 'application/octet-stream');
        res.send(data);
    });
});
        /**
     * GET /v1/search/{filter}/{query}
     * @summary Search for a specific beer (SQL Injection)
     * @description sqlmap -u 'http://localhost:5000/search/id/2*'
     * @tags beer
     * @param {string} query.path - the query to search for
     * @param {string} filter.path - the column
     * @return {array<Beer>} 200 - success response - application/json
     */

app.get('/v1/search/:filter/:query', async (req, res) => {
    try {
        const filter = req.params.filter;
        const query = req.params.query;

        // 1. Validate filter parameter
        const allowedFilters = ['id', 'name', 'brewery', 'style', 'abv', 'ibu', 'color'];
        if (!allowedFilters.includes(filter)) {  // ADDED ! (NOT operator)
            return res.status(400).json({
                error: 'Invalid filter parameter',
                allowed: allowedFilters
            });
        }

        // 2. Use Sequelize query with proper parameterization
        // and use parameterization only for the value
        const sql = `SELECT * FROM beers WHERE ${filter} = ?`;
        const result = await db.sequelize.query(sql, {
            replacements: [query],
            type: db.Sequelize.QueryTypes.SELECT
        });
        
        res.status(200).json(result);
    } catch (error) {
        console.error('SQL Error:', error);
        res.status(500).json({
            error: 'Database query failed',
            message: process.env.NODE_ENV === 'development' ? error.message : 'Internal server error'  
        });
    }
});
};