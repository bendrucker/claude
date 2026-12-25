#!/usr/bin/env ruby
# Normalize a vendor CSV into tab-separated rows for the loader.
require "csv"
CSV.foreach(ARGV.fetch(0), headers: true) do |row|
  next if row["sku"].to_s.strip.empty?
  puts [row["sku"].strip.upcase, format("%.2f", row["price"].to_f), row["name"].to_s.squeeze(" ")].join("\t")
end
